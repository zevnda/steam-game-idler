//! The open connection to somebody's Cloud: orders go in, answers and events come out. What's said on it is described
//! in the server's `api.rs`. It comes back by itself for as long as the app runs.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use futures::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};
use tokio::sync::{mpsc, oneshot, watch};
use tokio::time::timeout;
use tokio_tungstenite::tungstenite::Message;

use crate::achievement_unlocker::ACHIEVEMENT_UNLOCKER_STATE_EVENT;
use crate::auto_idle::rotation::AUTO_IDLE_LIST_CHANGED_EVENT;
use crate::card_farming::FARMING_STATE_EVENT;
use crate::error::{AppError, AppResult};
use crate::games::achievement_progress::ACHIEVEMENT_PROGRESS_EVENT;
use crate::idling::IDLE_STATE_EVENT;
use crate::steam_agent::AGENT_EVENT;

const SERVER: &str = "wss://cloud-api.steamgameidler.com/v1/live";
const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
/// The server gives an order two minutes, so its own answer comes first.
const ANSWER_TIMEOUT: Duration = Duration::from_secs(130);
/// The server hangs up after 90 seconds without a word.
const PING_EVERY: Duration = Duration::from_secs(30);
const SILENCE: Duration = Duration::from_secs(75);
const RECONNECT_WAITS: [u64; 5] = [2, 5, 15, 30, 60];

/// `{ account, online, accounts }`, whenever one of them changed.
const STATE_EVENT: &str = "cloud-state-changed";

/// Somebody connected with a code. No payload.
const DEVICES_EVENT: &str = "cloud-devices-changed";

type Order = (Value, oneshot::Sender<AppResult<Value>>);

#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CloudAccount {
    pub steam_id: String,
    pub username: String,
    /// `starting`, `running`, `signed_out`, `stopped` or `paused` (all of SGI Cloud is).
    pub status: String,
    /// Unix seconds.
    #[serde(default)]
    pub running_since: Option<i64>,
    /// How much of the last 7 days it was up while it was meant to be, in percent.
    #[serde(default)]
    pub uptime: Option<f64>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CloudState {
    pub online: bool,
    /// This computer, among the devices that can control it.
    pub device: Option<i64>,
    pub accounts: Vec<CloudAccount>,
}

/// One per account of the app that's in the beta.
#[derive(Default)]
pub struct CloudLinks(Mutex<HashMap<String, Arc<Link>>>);

pub struct Link {
    orders: mpsc::Sender<Order>,
    state: Arc<watch::Sender<CloudState>>,
}

impl CloudLinks {
    /// The connection of `account`, opened if there's none. `key` is what `cloud::client::join` got.
    pub fn open(&self, app: &AppHandle, account: &str, key: String) -> Arc<Link> {
        let mut links = self.0.lock().unwrap();
        if let Some(link) = links.get(account).filter(|link| !link.orders.is_closed()) {
            return link.clone();
        }
        let (orders, inbox) = mpsc::channel(64);
        let state = Arc::new(watch::channel(CloudState::default()).0);
        let link = Arc::new(Link {
            orders,
            state: state.clone(),
        });
        links.insert(account.to_string(), link.clone());
        let keeper = Keeper {
            app: app.clone(),
            account: account.to_string(),
            state,
        };
        tauri::async_runtime::spawn(keeper.run(key, inbox));
        link
    }
}

impl Link {
    pub fn state(&self) -> CloudState {
        self.state.borrow().clone()
    }

    /// The state once it's connected, or the current one if that takes too long.
    pub async fn connected(&self) -> CloudState {
        let mut state = self.state.subscribe();
        let _ = timeout(CONNECT_TIMEOUT, state.wait_for(|state| state.online)).await;
        self.state()
    }

    pub async fn order(&self, order: Value) -> AppResult<Value> {
        let (send, answer) = oneshot::channel();
        let gone = || AppError::Cloud("not connected".into());
        self.orders.try_send((order, send)).map_err(|_| gone())?;
        match timeout(ANSWER_TIMEOUT, answer).await {
            Ok(Ok(answer)) => answer,
            Ok(Err(_)) => Err(gone()),
            Err(_) => Err(AppError::Cloud("no answer".into())),
        }
    }
}

struct Keeper {
    app: AppHandle,
    account: String,
    state: Arc<watch::Sender<CloudState>>,
}

/// Why a connection is over.
enum End {
    Lost(String),
    /// The server doesn't want this one back: the key was removed, or their time in the beta is over.
    Refused(String),
    NotNeeded,
}

impl Keeper {
    async fn run(self, key: String, mut inbox: mpsc::Receiver<Order>) {
        let mut tries = 0;
        loop {
            let since = Instant::now();
            let end = self.connection(&key, &mut inbox).await;
            self.change(|state| state.online = false);
            match end {
                End::Lost(reason) => {
                    if since.elapsed() > Duration::from_secs(60) {
                        tries = 0;
                    }
                    // Once for each time it's gone, not for every try
                    if tries == 0 {
                        tracing::warn!(account = %self.account, reason, "cloud: not connected");
                    }
                }
                End::Refused(reason) => {
                    tracing::info!(account = %self.account, reason, "cloud: the server ended the connection");
                    self.change(|state| state.accounts.clear());
                    return;
                }
                End::NotNeeded => return,
            }
            let wait = tokio::time::sleep(Duration::from_secs(
                RECONNECT_WAITS[tries.min(RECONNECT_WAITS.len() - 1)],
            ));
            tries += 1;
            tokio::pin!(wait);
            loop {
                tokio::select! {
                    _ = &mut wait => break,
                    order = inbox.recv() => match order {
                        Some((_, answer)) => {
                            let _ = answer.send(Err(AppError::Cloud("not connected".into())));
                        }
                        None => return,
                    }
                }
            }
        }
    }

    fn change(&self, change: impl FnOnce(&mut CloudState)) {
        let changed = self.state.send_if_modified(|state| {
            let before = state.clone();
            change(state);
            *state != before
        });
        if changed {
            let state = self.state.borrow().clone();
            let payload = json!({ "account": self.account, "online": state.online, "device": state.device, "accounts": state.accounts });
            let _ = self.app.emit(STATE_EVENT, payload);
        }
    }

    fn set_accounts(&self, accounts: &Value) {
        if let Ok(accounts) = serde_json::from_value::<Vec<CloudAccount>>(accounts.clone()) {
            for CloudAccount {
                steam_id, status, ..
            } in &accounts
            {
                let before = self.state.borrow();
                let before = before.accounts.iter().find(|one| one.steam_id == *steam_id);
                if before.is_none_or(|before| before.status != *status) {
                    tracing::info!(steam_id, status, "cloud: account status");
                }
            }
            self.change(|state| state.accounts = accounts);
        }
    }

    async fn connection(&self, key: &str, inbox: &mut mpsc::Receiver<Order>) -> End {
        let lost = |e: &dyn std::fmt::Display| End::Lost(e.to_string());
        let mut socket =
            match timeout(CONNECT_TIMEOUT, tokio_tungstenite::connect_async(SERVER)).await {
                Ok(Ok((socket, _))) => socket,
                Ok(Err(e)) => return lost(&e),
                Err(e) => return lost(&e),
            };
        let hello = json!({ "key": key }).to_string();
        if let Err(e) = socket.send(Message::text(hello)).await {
            return lost(&e);
        }

        let mut waiting: HashMap<u64, (bool, oneshot::Sender<AppResult<Value>>)> = HashMap::new();
        let mut last_id = 0;
        let mut last_heard = Instant::now();
        let mut ping = tokio::time::interval(PING_EVERY);
        loop {
            tokio::select! {
                message = socket.next() => {
                    let text = match message {
                        Some(Ok(Message::Text(text))) => text,
                        Some(Ok(Message::Close(_))) | None => return lost(&"closed"),
                        Some(Err(e)) => return lost(&e),
                        Some(Ok(_)) => continue,
                    };
                    last_heard = Instant::now();
                    let Ok(message) = serde_json::from_str::<Value>(text.as_str()) else {
                        continue;
                    };
                    if let Some(id) = message["id"].as_u64() {
                        let Some((gives_accounts, answer)) = waiting.remove(&id) else {
                            continue;
                        };
                        let result = if message["ok"] == true {
                            if gives_accounts {
                                self.set_accounts(&message["result"]);
                            }
                            Ok(message["result"].clone())
                        } else {
                            let code = message["error"].as_str().unwrap_or("unknown");
                            Err(AppError::CloudRefused(code.to_string()))
                        };
                        let _ = answer.send(result);
                        continue;
                    }
                    match message["event"].as_str() {
                        Some("connected") => {
                            tracing::info!(account = %self.account, "cloud: connected");
                            self.set_accounts(&message["payload"]["accounts"]);
                            let device = message["payload"]["device"].as_i64();
                            self.change(|state| {
                                state.online = true;
                                state.device = device;
                            });
                        }
                        Some(refused @ ("wrong-key" | "not-accepted")) => return End::Refused(refused.into()),
                        Some("cloud-accounts-changed") => self.set_accounts(&message["payload"]),
                        Some(DEVICES_EVENT) => {
                            let _ = self.app.emit(DEVICES_EVENT, ());
                        }
                        // The same events as for an account that runs here, so the pages don't need to know. `cloud`
                        // tells the two apart, since the account is signed in here as well
                        Some(
                            event @ (IDLE_STATE_EVENT
                            | FARMING_STATE_EVENT
                            | ACHIEVEMENT_UNLOCKER_STATE_EVENT
                            | AUTO_IDLE_LIST_CHANGED_EVENT
                            | ACHIEVEMENT_PROGRESS_EVENT),
                        ) => {
                            let mut payload = message["payload"].clone();
                            payload["cloud"] = true.into();
                            let _ = self.app.emit(event, payload);
                        }
                        // Only this one of SteamUtility's events: the others are about its own sign-in there
                        Some(AGENT_EVENT) if message["payload"]["event"] == "playing_session" => {
                            let mut payload = message["payload"].clone();
                            payload["cloud"] = true.into();
                            let _ = self.app.emit(AGENT_EVENT, payload);
                        }
                        _ => {}
                    }
                }
                order = inbox.recv() => {
                    let Some((mut order, answer)) = order else {
                        return End::NotNeeded;
                    };
                    last_id += 1;
                    order["id"] = last_id.into();
                    let gives_accounts = order["do"].as_str().is_some_and(|name| name.ends_with("_account"));
                    waiting.insert(last_id, (gives_accounts, answer));
                    if let Err(e) = socket.send(Message::text(order.to_string())).await {
                        return lost(&e);
                    }
                }
                _ = ping.tick() => {
                    if last_heard.elapsed() > SILENCE {
                        return lost(&"silence");
                    }
                    waiting.retain(|_, (_, answer)| !answer.is_closed());
                    last_id += 1;
                    let order = json!({ "id": last_id, "do": "ping" }).to_string();
                    if let Err(e) = socket.send(Message::text(order)).await {
                        return lost(&e);
                    }
                }
            }
        }
    }
}
