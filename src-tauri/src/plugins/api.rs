//! Every `sgi.*` call a plugin can make, from its background script or its pages alike. Each one
//! checks its permission here, before doing anything: nothing further down knows about plugins.
//!
//! The names and shapes are public. Installed plugins rely on them, so add new calls rather than
//! changing these. `js/sdk.js` is the other half.

use std::borrow::Cow;
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;
use tokio::task::block_in_place;

use super::connection::Connections;
use super::discord::{Discord, Status};
use super::features::{self, Feature, FeatureStarts};
use super::files::{Files, Target};
use super::host::PluginHost;
use super::messages::{Layout, Types};
use super::package::Package;
use super::permissions::{Grants, Permission};
use super::socket::{Report, Sockets};
use super::storage::Storage;
use super::{web, PluginError, PluginResult};
use crate::credential_store;
use crate::games::commands::GamesAccount;
use crate::history;
use crate::idling::claims::{plugin_owner, IdleClaimsRegistry};
use crate::idling::{IdleTarget, IdlingManager};
use crate::steam_agent::ipc::RawSteamRequest;
use crate::steam_agent::AgentManager;

/// Tells the app's own page that something about a plugin changed (`kind`), or passes on what a
/// background script sent to its pages (`kind: "message"`).
pub const PLUGIN_EVENT: &str = "plugin-event";

const SECRET_KEYS_FILE: &str = ".secrets.json";
const STEAM_PATIENCE: Duration = Duration::from_secs(10);
const MAX_STEAM_PATIENCE: Duration = Duration::from_secs(120);
/// Steam's website sign-in lasts about a day. Asking for a new one this often keeps well clear of
/// that without asking on every request.
const STEAM_SESSION_AGE: Duration = Duration::from_secs(60 * 60);

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Account {
    /// The key `AgentManager` knows the account by.
    pub username: String,
    pub steam_id: String,
}

/// What a plugin asked to hear from Steam.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct Listening {
    pub notifications: HashSet<String>,
    pub messages: HashSet<u32>,
    pub games: HashSet<u32>,
}

/// What a plugin shows in the app's own interface.
#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UiState {
    pub badge: u32,
    pub running: bool,
    pub status: Option<String>,
}

/// One plugin, for one account (or for the whole app, with no account). Everything it can do is
/// limited to that account: there's no call that takes another one.
pub struct Instance {
    app: AppHandle,
    pub package: Arc<Package>,
    pub account: Option<Account>,
    grants: Grants,
    storage: Mutex<Storage>,
    settings: Mutex<Storage>,
    /// Only the keys. The OS credential store can't list what a plugin saved there, so this is how
    /// removing the plugin finds them (see [`delete_secrets`]).
    secret_keys: Mutex<Storage>,
    pub listening: Mutex<Listening>,
    pub ui: Mutex<UiState>,
    /// Held while its list of games changes, so two changes at once can't undo each other.
    changing_games: tokio::sync::Mutex<()>,
    steam_session: tokio::sync::Mutex<Option<(Instant, web::SteamSession)>>,
    sockets: Sockets,
    connections: Connections,
    pub discord: Discord,
    files: Files,
    /// What it was last told by [`Self::tell_if_new`], by event.
    told: Mutex<HashMap<&'static str, Value>>,
    pub goodbye: Goodbye,
}

/// A background script that listens for `stopping` gets a moment to finish up, see [`PluginHost::say_goodbye`].
#[derive(Default)]
pub struct Goodbye {
    pub wanted: AtomicBool,
    /// Its listeners are done.
    pub said: tokio::sync::Notify,
}

impl Instance {
    pub fn new(
        app: AppHandle,
        package: Arc<Package>,
        account: Option<Account>,
        grants: Grants,
        data_dir: &std::path::Path,
    ) -> Self {
        let owner = account
            .as_ref()
            .map_or_else(|| "app".to_string(), |account| account.steam_id.clone());
        Self {
            storage: Mutex::new(Storage::open(data_dir.join(format!("{owner}.json")))),
            settings: Mutex::new(Storage::open(
                data_dir.join(format!("{owner}.settings.json")),
            )),
            secret_keys: Mutex::new(Storage::open(
                data_dir.join(format!("{owner}{SECRET_KEYS_FILE}")),
            )),
            app,
            package,
            account,
            grants,
            listening: Mutex::default(),
            ui: Mutex::default(),
            changing_games: tokio::sync::Mutex::default(),
            steam_session: tokio::sync::Mutex::default(),
            sockets: Sockets::default(),
            connections: Connections::default(),
            discord: Discord::default(),
            files: Files::open(data_dir.join(format!("{owner}.files.json"))),
            told: Mutex::default(),
            goodbye: Goodbye::default(),
        }
    }

    pub fn host(&self) -> State<'_, PluginHost> {
        self.app.state()
    }

    pub fn id(&self) -> &str {
        &self.package.manifest.id
    }

    pub async fn call(&self, method: &str, params: Value) -> PluginResult<Value> {
        match method {
            "steam.call" => self.steam_call(params).await,
            "steam.send" => self.steam_send(params).await,
            "steam.sendToGame" => self.steam_send_to_game(params).await,
            "steam.listen" => self.steam_listen(params).await,
            "steam.encode" | "steam.decode" => translate(method, params),
            "steam.fetch" => self.steam_fetch(params).await,
            "steam.apiKey" => {
                self.grants.require(Permission::SteamWebRead)?;
                Ok(json!(web::api_key(&self.steam_session().await?).await?))
            }
            "steam.devices" => {
                self.grants.require(Permission::SteamWebRead)?;
                Ok(json!(web::devices(&self.steam_session().await?).await?))
            }
            "net.fetch" => {
                let response = web::fetch(read(params)?, self.grants.clone()).await?;
                Ok(json!(response))
            }

            "net.connect" => {
                let report = self.reporter("socket");
                self.sockets
                    .connect(read(params)?, &self.grants, report)
                    .await
            }
            "net.send" => self.sockets.send(read(params)?).await.map(|()| Value::Null),
            "net.close" => self
                .sockets
                .close(read(params)?)
                .await
                .map(|()| Value::Null),

            "games.list" => self.games().await,

            "net.open" => {
                let report = self.reporter("connection");
                self.connections
                    .open(read(params)?, &self.grants, report)
                    .await
                    .map(|()| Value::Null)
            }
            "net.write" => self
                .connections
                .write(read(params)?)
                .await
                .map(|()| Value::Null),
            "net.shut" => {
                self.connections.close(read(params)?);
                Ok(Value::Null)
            }

            "discord.setStatus" => {
                self.grants.require(Permission::DiscordStatus)?;
                self.show_in_discord(read(params)?).await.map(Value::Bool)
            }
            "discord.clearStatus" => {
                self.grants.require(Permission::DiscordStatus)?;
                self.discord.clear().await.map(|()| Value::Null)
            }

            "files.pick" => {
                let name = &self.shown_name();
                let picked = self.files.pick(&self.app, name, read(params)?).await?;
                Ok(json!(picked))
            }
            "files.saveAs" => {
                let name = &self.shown_name();
                let saved = self.files.save_as(&self.app, name, read(params)?).await?;
                Ok(json!(saved))
            }
            "files.picked" => Ok(json!(self.files.picked())),
            "files.forget" => {
                let target: Target = read(params)?;
                self.files.forget(target.id()).map(|()| Value::Null)
            }
            "files.list" => {
                let target = read(params)?;
                block_in_place(|| self.files.list(&target)).map(|entries| json!(entries))
            }
            "files.read" => {
                let target = read(params)?;
                block_in_place(|| self.files.read(&target)).map(|contents| json!(contents))
            }
            "files.write" => {
                #[derive(Deserialize)]
                #[serde(rename_all = "camelCase")]
                struct Contents {
                    body_b64: String,
                }
                let Contents { body_b64 } = read(params.clone())?;
                let target = read(params)?;
                block_in_place(|| self.files.write(&target, &body_b64)).map(|()| Value::Null)
            }
            "files.remove" => self.files.remove(&read(params)?).map(|()| Value::Null),

            "idle.set" => self.idle_set(params).await,
            "idle.add" => self.idle_add(params).await,
            "idle.remove" => self.idle_remove(params).await,
            "idle.get" => self.idle_get().await,

            "history.get" => self.history().await,

            "features.get" => {
                self.grants.require(Permission::Features)?;
                features::state(&self.app, &self.games_account()?).await
            }
            "features.stop" => {
                self.grants.require(Permission::Features)?;
                let FeatureName { feature } = read(params)?;
                tracing::info!(
                    plugin = self.id(),
                    feature = feature.name(),
                    "plugins: stopping a feature"
                );
                features::stop(&self.app, self.games_account()?, feature)
                    .await
                    .map(|()| Value::Null)
            }
            "features.start" => {
                self.grants.require(Permission::FeaturesStart)?;
                let FeatureName { feature } = read(params)?;
                self.account()?;
                tracing::info!(
                    plugin = self.id(),
                    feature = feature.name(),
                    "plugins: starting a feature"
                );
                self.app
                    .state::<FeatureStarts>()
                    .request(|id| {
                        self.emit(
                            "startFeature",
                            json!({ "id": id, "feature": feature.name() }),
                        );
                    })
                    .await
                    .map(|()| Value::Null)
            }

            "storage.get" => {
                let Key { key } = read(params)?;
                Ok(lock(&self.storage).get(&key).cloned().unwrap_or_default())
            }
            "storage.set" => {
                let KeyValue { key, value } = read(params)?;
                lock(&self.storage).set(&key, value).map(|()| Value::Null)
            }
            "storage.remove" => {
                let Key { key } = read(params)?;
                lock(&self.storage).remove(&key).map(|()| Value::Null)
            }
            "storage.keys" => {
                #[derive(Deserialize)]
                struct Prefix {
                    prefix: String,
                }
                let Prefix { prefix } = read(params)?;
                Ok(json!(lock(&self.storage).keys(&prefix)))
            }

            "settings.all" => Ok(Value::Object(self.settings())),
            "settings.set" => self.set_setting(params),

            "secrets.get" => {
                let key = self.secret_key(params.clone())?;
                blocking(move || credential_store::load_plugin_secret(&key))
                    .await
                    .map(|secret| json!(secret))
            }
            "secrets.set" => {
                #[derive(Deserialize)]
                struct Secret {
                    value: String,
                }
                let key = self.secret_key(params.clone())?;
                let Secret { value } = read(params)?;
                // First, so there's never a secret nothing knows about.
                lock(&self.secret_keys).set(&key, Value::Bool(true))?;
                blocking(move || credential_store::save_plugin_secret(&key, &value))
                    .await
                    .map(|()| Value::Null)
            }
            "secrets.remove" => {
                let key = self.secret_key(params)?;
                let saved_as = key.clone();
                blocking(move || credential_store::delete_plugin_secret(&key)).await?;
                lock(&self.secret_keys).remove(&saved_as)?;
                Ok(Value::Null)
            }

            "clipboard.read" => {
                self.grants.require(Permission::Clipboard)?;
                // An empty clipboard, or one holding a picture, is an error here and just no text to
                // a plugin.
                Ok(json!(self.app.clipboard().read_text().unwrap_or_default()))
            }
            "clipboard.write" => {
                #[derive(Deserialize)]
                struct Text {
                    text: String,
                }
                self.grants.require(Permission::Clipboard)?;
                let Text { text } = read(params)?;
                self.app
                    .clipboard()
                    .write_text(text)
                    .map_err(|e| PluginError::RequestFailed(e.to_string()))?;
                Ok(Value::Null)
            }
            "notify" => self.notify(params),
            "openLink" => self.open_link(params),

            "stopping.listen" => {
                self.goodbye.wanted.store(true, Ordering::Relaxed);
                Ok(Value::Null)
            }
            "stopping.done" => {
                self.goodbye.said.notify_one();
                Ok(Value::Null)
            }

            "ui.send" => {
                #[derive(Deserialize)]
                struct Message {
                    event: String,
                    #[serde(default)]
                    data: Value,
                }
                let Message { event, data } = read(params)?;
                self.emit("message", json!({ "event": event, "data": data }));
                Ok(Value::Null)
            }
            "ui.setBadge" => {
                #[derive(Deserialize)]
                struct Badge {
                    count: u32,
                }
                let Badge { count } = read(params)?;
                self.change_ui(|ui| ui.badge = count)
            }
            "ui.setRunning" => {
                #[derive(Deserialize)]
                struct Running {
                    running: bool,
                }
                let Running { running } = read(params)?;
                self.change_ui(|ui| ui.running = running)
            }
            "ui.setStatus" => {
                #[derive(Deserialize)]
                struct Status {
                    text: Option<String>,
                }
                let Status { text } = read(params)?;
                let text = text.map(|text| text.chars().take(120).collect());
                self.change_ui(|ui| ui.status = text)
            }

            _ => Err(PluginError::InvalidArgument(format!(
                "there's no \"{method}\" call"
            ))),
        }
    }

    /// Sends what happens on a connection to this plugin's background script, as `event`.
    fn reporter(&self, event: &'static str) -> Report {
        let (app, id) = (self.app.clone(), self.id().to_string());
        let account = self
            .account
            .as_ref()
            .map(|account| account.username.clone());
        Arc::new(move |data| {
            app.state::<PluginHost>()
                .plugin_event(&id, account.as_deref(), event, data);
        })
    }

    async fn show_in_discord(&self, status: Status) -> PluginResult<bool> {
        let app_id = status.application(self.package.manifest.discord_app_id.as_deref())?;
        let connected = self.reporter("discord-connected");
        let disconnected = self.reporter("discord-disconnected");
        let on_connection = Arc::new(move |is_connected: bool| {
            if is_connected {
                connected(Value::Null);
            } else {
                disconnected(Value::Null);
            }
        });
        self.discord.show(app_id, status, on_connection).await
    }

    fn account(&self) -> PluginResult<&Account> {
        self.account.as_ref().ok_or_else(|| {
            PluginError::InvalidArgument(
                "a plugin with \"scope\": \"app\" has no Steam account".to_string(),
            )
        })
    }

    fn games_account(&self) -> PluginResult<GamesAccount> {
        Ok(GamesAccount::Agent {
            username: self.account()?.username.clone(),
        })
    }

    async fn steam_call(&self, params: Value) -> PluginResult<Value> {
        #[derive(Deserialize)]
        struct Call {
            method: String,
        }
        let Call { method } = read(params.clone())?;
        self.grants.require(service_permission(&method))?;
        let layouts = (Layout::of_request(&method), Layout::of_reply(&method));
        self.raw_steam(
            "steam_call",
            None,
            params,
            layouts,
            RawSteamRequest {
                method: Some(method),
                allow_steam_guard: Some(self.grants.allows(&Permission::SteamGuard)),
                ..Default::default()
            },
        )
        .await
    }

    async fn steam_send(&self, params: Value) -> PluginResult<Value> {
        let MsgType { msg_type } = read(params.clone())?;
        self.grants
            .require_message(Permission::for_steam_message(msg_type))?;
        self.raw_steam(
            "steam_send",
            None,
            params,
            (Layout::of_message(msg_type), None),
            RawSteamRequest {
                msg_type: Some(msg_type),
                ..Default::default()
            },
        )
        .await
    }

    async fn steam_send_to_game(&self, params: Value) -> PluginResult<Value> {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Game {
            app_id: u32,
        }
        self.grants.require(Permission::SteamGameServers)?;
        let MsgType { msg_type } = read(params.clone())?;
        let Game { app_id } = read(params.clone())?;
        self.raw_steam(
            "steam_gc_send",
            Some(app_id),
            params,
            // Every game has messages of its own, so there's nothing to look up.
            (None, None),
            RawSteamRequest {
                msg_type: Some(msg_type),
                ..Default::default()
            },
        )
        .await
    }

    /// Fills in what the three sending calls share, and translates the message both ways: `layouts` is
    /// how the request and its reply are laid out, as far as the app knows. Takes only named fields from `params`, so a
    /// plugin can't reach the ones the app decides.
    async fn raw_steam(
        &self,
        cmd: &'static str,
        app_id: Option<u32>,
        params: Value,
        layouts: (Option<Layout>, Option<Layout>),
        raw: RawSteamRequest,
    ) -> PluginResult<Value> {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Options {
            /// The message as an object, or `payload_b64` as bytes.
            #[serde(default)]
            message: Option<Value>,
            #[serde(default)]
            payload_b64: Option<String>,
            /// Layouts to use instead of the app's own.
            #[serde(default)]
            request_type: Option<Layout>,
            #[serde(default)]
            reply_type: Option<Layout>,
            /// Messages those two mention that the app doesn't have either.
            #[serde(default)]
            types: Types,
            #[serde(default)]
            is_proto: Option<bool>,
            #[serde(default)]
            await_reply: Option<bool>,
            #[serde(default)]
            timeout_ms: Option<u64>,
        }
        let options: Options = read(params)?;
        let patience = options
            .timeout_ms
            .map_or(STEAM_PATIENCE, Duration::from_millis)
            .min(MAX_STEAM_PATIENCE);
        let (known_request, known_reply) = layouts;
        let payload = match (&options.message, options.payload_b64) {
            (Some(message), _) => {
                let layout = options.request_type.or(known_request).ok_or_else(|| {
                    PluginError::InvalidArgument(
                        "SGI has no definition for this message, so pass requestType or bytes"
                            .to_string(),
                    )
                })?;
                BASE64.encode(layout.encode(message, &options.types)?)
            }
            (None, payload) => payload.unwrap_or_default(),
        };
        let raw = RawSteamRequest {
            payload_b64: Some(payload),
            is_proto: options.is_proto,
            await_reply: options.await_reply,
            timeout_ms: Some(patience.as_millis() as u32),
            ..raw
        };
        let mut reply = self
            .app
            .state::<AgentManager>()
            .raw_steam(&self.account()?.username, cmd, app_id, None, raw, patience)
            .await
            .map_err(|e| PluginError::Steam(e.code()))?;
        let layout = options.reply_type.or(known_reply).or_else(|| {
            // An ordinary message is answered by another, with a layout of its own.
            let msg_type = reply["msgType"].as_u64().filter(|_| cmd == "steam_send")?;
            Layout::of_message(u32::try_from(msg_type).ok()?)
        });
        add_message(&mut reply, layout, &options.types);
        Ok(reply)
    }

    async fn steam_listen(&self, params: Value) -> PluginResult<Value> {
        let wanted: Listening = read(params)?;
        for method in &wanted.notifications {
            self.grants.require(service_permission(method))?;
        }
        for msg_type in &wanted.messages {
            self.grants
                .require_message(Permission::for_steam_message(*msg_type))?;
        }
        if !wanted.games.is_empty() {
            self.grants.require(Permission::SteamGameServers)?;
        }
        let account = self.account()?;
        *lock(&self.listening) = wanted;
        PluginHost::update_listening(&self.app, &account.username).await?;
        Ok(Value::Null)
    }

    async fn steam_fetch(&self, params: Value) -> PluginResult<Value> {
        let request: web::Request = read(params)?;
        self.grants.require(web::steam_permission(&request)?)?;
        let session = self.steam_session().await?;
        Ok(json!(web::steam_fetch(request, session).await?))
    }

    async fn steam_session(&self) -> PluginResult<web::SteamSession> {
        let username = &self.account()?.username;
        // Held while asking, so requests made together share one sign-in.
        let mut saved = self.steam_session.lock().await;
        if let Some((made, session)) = saved.as_ref() {
            if made.elapsed() < STEAM_SESSION_AGE {
                return Ok(session.clone());
            }
        }
        let web_session = self
            .app
            .state::<AgentManager>()
            .get_web_session(username)
            .await
            .map_err(|e| PluginError::Steam(e.code()))?;
        let cookies = crate::steam_community::SteamCookies {
            sid: crate::steam_community::session::generate_session_id(),
            sls: web_session.steam_login_secure,
            sma: None,
        };
        let session = web::SteamSession {
            cookie_header: crate::steam_community::cookie_header("", &cookies),
            // The cookie is `<steamid>||<token>`, with the bars encoded.
            access_token: urlencoding::decode(&cookies.sls)
                .ok()
                .and_then(|cookie| Some(cookie.split_once("||")?.1.to_string()))
                .unwrap_or_default(),
            session_id: cookies.sid,
        };
        *saved = Some((Instant::now(), session.clone()));
        Ok(session)
    }

    /// The account's games as SGI's own Games page has them: family-shared ones included, hidden ones
    /// left out. Read from the saved list, so it's empty until that page has loaded once.
    async fn games(&self) -> PluginResult<Value> {
        #[derive(Serialize)]
        #[serde(rename_all = "camelCase")]
        struct Game {
            app_id: u32,
            name: String,
            playtime_minutes: u64,
            /// When it was last played, in Unix seconds. 0 if that isn't known.
            last_played: u64,
        }
        // The same thing asking Steam for the list takes.
        self.grants
            .require(Permission::SteamService("Player".to_string()))?;
        let steam_id = self.account()?.steam_id.clone();
        let failed = |e: crate::error::AppError| PluginError::Storage(e.code());
        let (app, id) = (self.app.clone(), steam_id.clone());
        let saved = tauri::async_runtime::spawn_blocking(move || {
            crate::games::commands::get_owned_games_cache(app, id)
        })
        .await
        .map_err(|e| PluginError::Storage(e.to_string()))?
        .map_err(failed)?;
        let visible =
            crate::hidden_games::cache::visible(&self.app, &steam_id, saved, |game| game.app_id)
                .await
                .map_err(failed)?;
        let games: Vec<Game> = visible
            .into_iter()
            .map(|game| Game {
                app_id: game.app_id,
                name: game.name.unwrap_or_default(),
                playtime_minutes: game.playtime_forever_minutes,
                last_played: game.rtime_last_played,
            })
            .collect();
        Ok(json!(games))
    }

    /// What SGI did for the account today and in each month, the same totals everyone gets under My statistics. The detail
    /// by day and by game is part of a PRO plan, so it isn't here.
    async fn history(&self) -> PluginResult<Value> {
        self.grants.require(Permission::Features)?;
        let (app, id) = (self.app.clone(), self.account()?.steam_id.clone());
        let (today, months) = tauri::async_runtime::spawn_blocking(move || {
            Ok((history::today(&app, &id)?, history::totals(&app, &id)?))
        })
        .await
        .map_err(|e| PluginError::Storage(e.to_string()))?
        .map_err(|e: crate::error::AppError| PluginError::Storage(e.code()))?;
        // Written out, because the names are public and the app's own have to stay free to change.
        let public = |counts: &history::Counts| {
            json!({
                "idleSeconds": counts.idle_secs,
                "cards": counts.cards,
                "achievements": counts.achievements,
                "freeGames": counts.free_games,
                "badges": counts.badges,
                "boosters": counts.boosters,
                "gems": counts.gems,
                "itemsListed": counts.items_listed,
            })
        };
        let months: Map<String, Value> = months
            .iter()
            .map(|(month, counts)| (month.clone(), public(counts)))
            .collect();
        Ok(json!({ "today": public(&today), "months": months }))
    }

    async fn idle_set(&self, params: Value) -> PluginResult<Value> {
        self.grants.require(Permission::Idle)?;
        let games: IdleGames = read(params)?;
        let _changing = self.changing_games.lock().await;
        self.claim_games(games.into()).await?;
        self.idle_get().await
    }

    async fn idle_add(&self, params: Value) -> PluginResult<Value> {
        self.grants.require(Permission::Idle)?;
        let added: Vec<IdleTarget> = read::<IdleGames>(params)?.into();
        let _changing = self.changing_games.lock().await;
        let mut games = self.claimed_games().await?;
        // One that's already there keeps its place, with the newer name.
        games.retain(|game| !added.iter().any(|added| added.app_id == game.app_id));
        games.extend(added);
        self.claim_games(games).await?;
        self.idle_get().await
    }

    async fn idle_remove(&self, params: Value) -> PluginResult<Value> {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Ids {
            app_ids: Vec<u32>,
        }
        self.grants.require(Permission::Idle)?;
        let Ids { app_ids } = read(params)?;
        let _changing = self.changing_games.lock().await;
        let mut games = self.claimed_games().await?;
        games.retain(|game| !app_ids.contains(&game.app_id));
        self.claim_games(games).await?;
        self.idle_get().await
    }

    async fn claimed_games(&self) -> PluginResult<Vec<IdleTarget>> {
        self.app
            .state::<IdleClaimsRegistry>()
            .owner_claim(
                &self.app.state::<AgentManager>(),
                &self.games_account()?,
                &plugin_owner(self.id()),
            )
            .await
            .map_err(|e| PluginError::Steam(e.code()))
    }

    /// Sets which games this plugin has idling. Also what lets go of them when it stops.
    pub async fn claim_games(&self, targets: Vec<IdleTarget>) -> PluginResult<()> {
        let account = self.games_account()?;
        self.app
            .state::<IdleClaimsRegistry>()
            .replace_owner_claim(
                &self.app,
                self.app.state::<AgentManager>(),
                self.app.state::<IdlingManager>(),
                account,
                Cow::Owned(plugin_owner(self.id())),
                targets,
            )
            .await
            .map(|_| ())
            .map_err(|e| PluginError::Steam(e.code()))
    }

    /// `mine` is what this plugin asked for, `idling` everything that's really idling. A game in
    /// `mine` but not `idling` lost its place to Steam's limit of 32. While `paused`, the user is
    /// playing on another device, and everything in `idling` carries on once they stop.
    ///
    /// Needs no permission: only starting and stopping games does.
    pub async fn idle_get(&self) -> PluginResult<Value> {
        let account = self.games_account()?;
        let agents = self.app.state::<AgentManager>();
        let claims = self.app.state::<IdleClaimsRegistry>();
        let failed = |e: crate::error::AppError| PluginError::Steam(e.code());
        let idling = claims.announced(&agents, &account).await.map_err(failed)?;
        let mine: Vec<u32> = self
            .claimed_games()
            .await?
            .iter()
            .map(|target| target.app_id)
            .collect();
        let username = &self.account()?.username;
        let paused = agents.playing_session(username).await.blocked;
        Ok(json!({ "mine": mine, "idling": idling, "paused": paused }))
    }

    /// Every setting from the manifest: the saved value where it still fits, or else the default.
    /// Plus whatever a plugin with its own settings page saved.
    pub fn settings(&self) -> Map<String, Value> {
        let saved = lock(&self.settings);
        let declared = &self.package.manifest.settings;
        let mut all: Map<String, Value> = Map::new();
        if declared.is_empty() {
            for key in saved.keys("") {
                all.insert(key.to_string(), saved.get(key).cloned().unwrap_or_default());
            }
        }
        for setting in declared {
            let value = saved
                .get(&setting.key)
                .filter(|value| setting.accepts(value))
                .cloned()
                .unwrap_or_else(|| setting.default_value());
            all.insert(setting.key.clone(), value);
        }
        all
    }

    fn set_setting(&self, params: Value) -> PluginResult<Value> {
        let KeyValue { key, value } = read(params)?;
        let declared = &self.package.manifest.settings;
        let fits = declared.is_empty()
            || declared
                .iter()
                .any(|setting| setting.key == key && setting.accepts(&value));
        if !fits {
            return Err(PluginError::InvalidArgument(format!(
                "\"{key}\" can't be set to that"
            )));
        }
        lock(&self.settings).set(&key, value)?;
        self.tell("settings-changed", Value::Object(self.settings()));
        Ok(Value::Null)
    }

    /// Sends an event to the background script and to its open pages.
    pub fn tell(&self, event: &str, data: Value) {
        self.app.state::<PluginHost>().plugin_event(
            self.id(),
            self.account
                .as_ref()
                .map(|account| account.username.as_str()),
            event,
            data.clone(),
        );
        self.emit("message", json!({ "event": event, "data": data }));
    }

    /// The same, unless it's exactly what the last one of these said.
    pub fn tell_if_new(&self, event: &'static str, data: &Value) {
        let last = lock(&self.told).insert(event, data.clone());
        if last.as_ref() != Some(data) {
            self.tell(event, data.clone());
        }
    }

    pub fn sees_features(&self) -> bool {
        self.grants.allows(&Permission::Features)
    }

    /// Keyed so no plugin, or account, can name another's.
    fn secret_key(&self, params: Value) -> PluginResult<String> {
        self.grants.require(Permission::Secrets)?;
        let Key { key } = read(params)?;
        if key.is_empty() || key.len() > 100 {
            return Err(PluginError::InvalidArgument(
                "a secret's key must be 1-100 bytes".to_string(),
            ));
        }
        let account = self
            .account
            .as_ref()
            .map_or("app", |account| account.steam_id.as_str());
        Ok(format!("{}/{account}/{key}", self.id()))
    }

    /// The plugin's name in the app's language.
    pub fn shown_name(&self) -> String {
        let language = self.app.state::<PluginHost>().language();
        self.package.manifest.name_in(&language).to_string()
    }

    /// Always headed by the plugin's name, so one can't pass its notifications off as the app's.
    fn notify(&self, params: Value) -> PluginResult<Value> {
        #[derive(Deserialize)]
        struct Notification {
            title: String,
            #[serde(default)]
            body: String,
        }
        self.grants.require(Permission::Notifications)?;
        let Notification { title, body } = read(params)?;
        let text = if body.is_empty() {
            title
        } else {
            format!("{title}\n{body}")
        };
        self.app
            .notification()
            .builder()
            .title(self.shown_name())
            .body(text.chars().take(500).collect::<String>())
            .show()
            .map_err(|e| PluginError::RequestFailed(e.to_string()))?;
        Ok(Value::Null)
    }

    /// Opens straight away for Steam's own pages and anywhere the plugin may already send requests.
    /// Anywhere else the user is asked first and shown the address, since one can carry data out just
    /// as well as a request.
    fn open_link(&self, params: Value) -> PluginResult<Value> {
        #[derive(Deserialize)]
        struct Link {
            url: String,
        }
        let Link { url } = read(params)?;
        let url = tauri::Url::parse(&url)
            .ok()
            .filter(|url| url.scheme() == "https")
            .ok_or_else(|| PluginError::InvalidArgument("only https links open".to_string()))?;
        let host = url.host_str().unwrap_or_default();
        if !matches!(host, "steamcommunity.com" | "store.steampowered.com") {
            let permission = Permission::Net(host.to_string());
            if !self.grants.allows(&permission) {
                self.emit("openLink", json!({ "url": url.as_str() }));
                return Ok(Value::Null);
            }
        }
        self.app
            .opener()
            .open_url(url.as_str(), None::<&str>)
            .map_err(|e| PluginError::RequestFailed(e.to_string()))?;
        Ok(Value::Null)
    }

    fn change_ui(&self, change: impl FnOnce(&mut UiState)) -> PluginResult<Value> {
        let state = {
            let mut ui = lock(&self.ui);
            change(&mut ui);
            ui.clone()
        };
        self.emit("state", json!(state));
        Ok(Value::Null)
    }

    fn emit(&self, kind: &str, data: Value) {
        let _ = self.app.emit(
            PLUGIN_EVENT,
            json!({
                "pluginId": self.id(),
                "account": self.account.as_ref().map(|account| &account.username),
                "kind": kind,
                "data": data,
            }),
        );
    }
}

/// Deletes every secret a plugin saved, for every account, from the keys listed in its data folder.
pub(super) fn delete_secrets(data_dir: &std::path::Path) {
    let Ok(files) = std::fs::read_dir(data_dir) else {
        return;
    };
    for path in files.flatten().map(|file| file.path()) {
        if !path.to_string_lossy().ends_with(SECRET_KEYS_FILE) {
            continue;
        }
        for key in Storage::open(path).keys("") {
            if let Err(e) = credential_store::delete_plugin_secret(key) {
                tracing::warn!(error = %e, "plugins: failed to delete a saved secret");
            }
        }
    }
}

/// Adds the translated message to something Steam sent, beside its bytes. One that doesn't translate
/// is passed on without: the plugin still has the bytes, and Steam may have changed the message.
pub(super) fn add_message(sent: &mut Value, layout: Option<Layout>, types: &Types) {
    let (Some(layout), Some(payload)) = (layout, sent["payloadB64"].as_str()) else {
        return;
    };
    match BASE64
        .decode(payload)
        .map_err(|e| PluginError::InvalidArgument(e.to_string()))
        .and_then(|bytes| layout.decode(&bytes, types))
    {
        Ok(message) => sent["message"] = message,
        Err(e) => {
            tracing::warn!(error = %e, ?layout, "plugins: a message from Steam didn't translate")
        }
    }
}

/// Between an object and bytes, without sending anything: for messages that arrive by themselves, such as
/// a game server's, which the app can't know the layout of.
fn translate(method: &str, params: Value) -> PluginResult<Value> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Translate {
        #[serde(default)]
        message: Value,
        #[serde(default)]
        payload_b64: String,
        r#type: Layout,
        #[serde(default)]
        types: Types,
    }
    let wanted: Translate = read(params)?;
    if method == "steam.encode" {
        let bytes = wanted.r#type.encode(&wanted.message, &wanted.types)?;
        return Ok(BASE64.encode(bytes).into());
    }
    let bytes = BASE64
        .decode(wanted.payload_b64)
        .map_err(|_| PluginError::InvalidArgument("invalid bytes".to_string()))?;
    wanted.r#type.decode(&bytes, &wanted.types)
}

/// What a method such as `Player.GetBadges#1` needs. Notifications come from a service's "Client" twin
/// (`FriendMessagesClient` for `FriendMessages`), and hearing one is reading, whatever it's called.
fn service_permission(method: &str) -> Permission {
    let (service, name) = method.split_once('.').unwrap_or((method, ""));
    let twin_of = match service {
        // The one service whose own name ends that way.
        "RemoteClient" => None,
        "RemoteClientSteamClient" => Some("RemoteClient"),
        service => service.strip_suffix("Client"),
    };
    match twin_of {
        Some(service) => Permission::for_steam_method(service, "Get"),
        None => Permission::for_steam_method(service, name),
    }
}

#[derive(Deserialize)]
struct Key {
    key: String,
}

#[derive(Deserialize)]
struct IdleGames {
    games: Vec<IdleGame>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct IdleGame {
    app_id: u32,
    #[serde(default)]
    name: String,
}

impl From<IdleGames> for Vec<IdleTarget> {
    fn from(games: IdleGames) -> Self {
        games
            .games
            .into_iter()
            .map(|game| IdleTarget {
                app_id: game.app_id,
                name: game.name,
            })
            .collect()
    }
}

#[derive(Deserialize)]
struct FeatureName {
    feature: Feature,
}

#[derive(Deserialize)]
struct KeyValue {
    key: String,
    value: Value,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MsgType {
    msg_type: u32,
}

fn read<T: DeserializeOwned>(params: Value) -> PluginResult<T> {
    serde_json::from_value(params).map_err(|e| PluginError::InvalidArgument(e.to_string()))
}

/// A poisoned lock only means another call panicked, and none of these leave their data half-changed.
pub(super) fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// The credential store blocks, and on Linux can wait on the user unlocking it.
async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> crate::error::AppResult<T> + Send + 'static,
) -> PluginResult<T> {
    let failed = || PluginError::Storage("the secure storage isn't available".to_string());
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|_| failed())?
        .map_err(|_| failed())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_method_needs_its_own_services_permission() {
        let needs = |method: &str| service_permission(method).to_string();
        assert_eq!(needs("Player.GetBadges#1"), "steam:Player");
        assert_eq!(needs("RemoteClient.GetPairingInfo#1"), "steam:RemoteClient");
        assert_eq!(needs("Player.RemoveFriend#1"), "steam:Player:write");
        assert_eq!(
            needs("PlayerClient.NotifyLastPlayedTimes#1"),
            "steam:Player"
        );
        assert_eq!(
            needs("FriendMessagesClient.IncomingMessage#1"),
            "steam:FriendMessages"
        );
        assert_eq!(needs("TwoFactor.AddAuthenticator#1"), "steam-guard");
        assert_eq!(needs("twofactor.QueryStatus#1"), "steam-guard");
    }
}
