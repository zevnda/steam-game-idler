use std::collections::HashMap;
use std::future::Future;
use std::sync::{Arc, LazyLock};

use serde_json::{json, Map, Value};
use tauri::{async_runtime::spawn_blocking, AppHandle, State};
use tokio::sync::Mutex;

use super::client::{self, Membership};
use super::live::{CloudLinks, CloudState, Link};
use super::sign_in::{password_key, CloudSignIns};
use crate::credential_store;
use crate::error::{AppError, AppResult};
use crate::games::commands::GamesAccount;
use crate::history::{self, Parcel};
use crate::platform;
use crate::steam_agent::{AgentManager, LoginOutcome, QrChallenge};

/// Where this account is with Cloud. `None` when it never asked for it on this computer, and then nothing is sent.
#[tauri::command]
pub async fn get_cloud_membership(
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<Option<Membership>> {
    let (_, steam_id) = signed_in(&agent_manager, &account).await?;
    let Some(key) = saved_key(&steam_id).await? else {
        return Ok(None);
    };
    match client::membership(&key).await {
        // Removed on another device, or everything was deleted: as if it never asked
        Err(AppError::CloudRefused(code)) if code == "wrong_key" => {
            forget_key(&steam_id).await?;
            Ok(None)
        }
        result => result.map(Some),
    }
}

/// The server doesn't know it any more.
async fn forget_key(steam_id: &str) -> AppResult<()> {
    let id = steam_id.to_string();
    on_disk(move || credential_store::delete_cloud_key(&id)).await?;
    KEYS.lock().await.insert(steam_id.to_string(), Some(None));
    tracing::info!(steam_id, "cloud: this computer isn't connected any more");
    Ok(())
}

/// Asks to join the beta. The user agreed to sending their answers by pressing the button.
#[tauri::command]
pub async fn apply_for_cloud(
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    answers: Map<String, Value>,
    email: Option<String>,
    plan: Option<String>,
) -> AppResult<Membership> {
    let (username, steam_id) = signed_in(&agent_manager, &account).await?;
    let send =
        async |key: String| client::apply(&key, &answers, email.as_deref(), plan.as_deref()).await;
    let apply = async {
        if let Some(key) = saved_key(&steam_id).await? {
            match send(key).await {
                // Everything about them was deleted since, and they're asking again
                Err(AppError::CloudRefused(code)) if code == "wrong_key" => {
                    forget_key(&steam_id).await?
                }
                result => return result,
            }
        }
        send(new_key(&agent_manager, username, &steam_id).await?).await
    };
    let membership = apply
        .await
        .inspect_err(|e| tracing::warn!(steam_id, error = %e, "cloud: couldn't apply"))?;
    tracing::info!(steam_id, status = %membership.status, "cloud: applied for the beta");
    Ok(membership)
}

/// For somebody who joined on another computer: connects this one, without the questions. Steam confirms who they are.
#[tauri::command]
pub async fn connect_this_computer(
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<Membership> {
    let (username, steam_id) = signed_in(&agent_manager, &account).await?;
    let connect = async {
        if let Some(key) = saved_key(&steam_id).await? {
            match client::membership(&key).await {
                Err(AppError::CloudRefused(code)) if code == "wrong_key" => {
                    forget_key(&steam_id).await?
                }
                result => return result,
            }
        }
        client::membership(&new_key(&agent_manager, username, &steam_id).await?).await
    };
    let membership = connect.await.inspect_err(
        |e| tracing::warn!(steam_id, error = %e, "cloud: couldn't connect this computer"),
    )?;
    tracing::info!(steam_id, status = %membership.status, "cloud: connected this computer");
    Ok(membership)
}

/// Makes this computer one of the user's devices, and keeps its key.
async fn new_key(
    agent_manager: &AgentManager,
    username: &str,
    steam_id: &str,
) -> AppResult<String> {
    let key = client::join(agent_manager, username, steam_id).await?;
    let (id, saved) = (steam_id.to_string(), key.clone());
    on_disk(move || credential_store::save_cloud_key(&id, &saved)).await?;
    let known = Some(Some(key.clone()));
    KEYS.lock().await.insert(steam_id.to_string(), known);
    Ok(key)
}

/// Shows a QR code for the Cloud's own sign-in. Its events come as `steam-agent-event`, like those of a normal one, and
/// `cloud_sign_in` says that it's ready for [`add_to_cloud`].
#[tauri::command]
pub async fn begin_cloud_qr_sign_in(
    app_handle: AppHandle,
    sign_ins: State<'_, CloudSignIns>,
) -> AppResult<QrChallenge> {
    sign_ins.begin_qr(&app_handle).await
}

/// The same with a password. Its events come under [`password_key`].
#[tauri::command]
pub async fn cloud_sign_in(
    app_handle: AppHandle,
    sign_ins: State<'_, CloudSignIns>,
    username: String,
    password: String,
) -> AppResult<LoginOutcome> {
    sign_ins
        .with_password(&app_handle, &username, &password)
        .await
}

#[tauri::command]
pub async fn submit_cloud_guard_code(
    sign_ins: State<'_, CloudSignIns>,
    username: String,
    code: String,
) -> AppResult<()> {
    sign_ins.submit_guard_code(&username, code).await
}

/// `session_key` is the QR code's, or none for the one with the password.
#[tauri::command]
pub async fn cancel_cloud_sign_in(
    sign_ins: State<'_, CloudSignIns>,
    session_key: Option<String>,
    username: Option<String>,
) -> AppResult<()> {
    let key = session_key.or(username.as_deref().map(password_key));
    if let Some(key) = key {
        sign_ins.cancel(&key).await;
    }
    Ok(())
}

/// Opens the connection to this account's Cloud, or gives the state of the one that's open.
#[tauri::command]
pub async fn connect_cloud(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    links: State<'_, CloudLinks>,
    account: GamesAccount,
) -> AppResult<CloudState> {
    let link = link(&app_handle, &agent_manager, &links, &account).await?;
    Ok(link.connected().await)
}

/// Puts the account in the Cloud with the sign-in made for it, see [`begin_cloud_qr_sign_in`].
#[tauri::command]
pub async fn add_to_cloud(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    links: State<'_, CloudLinks>,
    sign_ins: State<'_, CloudSignIns>,
    account: GamesAccount,
    session_key: String,
) -> AppResult<CloudState> {
    let (username, steam_id) = signed_in(&agent_manager, &account).await?;
    let sign_in = sign_ins
        .take(&session_key)
        .ok_or_else(|| AppError::CloudRefused("no_sign_in".into()))?;
    // A place belongs to an account for a month, so it can't go to one that was scanned by mistake
    if AgentManager::key_for(&sign_in.username) != AgentManager::key_for(username) {
        return Err(AppError::CloudRefused("other_account".into()));
    }
    let link = link(&app_handle, &agent_manager, &links, &account).await?;
    link.connected().await;
    link.order(
        json!({ "do": "add_account", "username": sign_in.username, "signIn": sign_in.token_b64 }),
    )
    .await
    .inspect_err(|e| tracing::warn!(steam_id, error = %e, "cloud: couldn't add the account"))?;
    tracing::info!(steam_id, "cloud: account added");
    Ok(link.state())
}

/// Ends the Cloud's sign-in and deletes it there.
#[tauri::command]
pub async fn remove_from_cloud(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    links: State<'_, CloudLinks>,
    account: GamesAccount,
) -> AppResult<CloudState> {
    let (username, steam_id) = signed_in(&agent_manager, &account).await?;
    let link = link(&app_handle, &agent_manager, &links, &account).await?;
    link.order(json!({ "do": "remove_account", "steamId": steam_id }))
        .await
        .inspect_err(
            |e| tracing::warn!(steam_id, error = %e, "cloud: couldn't remove the account"),
        )?;
    agent_manager.other_side_stopped(username).await;
    tracing::info!(steam_id, "cloud: account removed");
    Ok(link.state())
}

#[tauri::command]
pub async fn set_cloud_running(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    links: State<'_, CloudLinks>,
    account: GamesAccount,
    running: bool,
) -> AppResult<CloudState> {
    let (username, steam_id) = signed_in(&agent_manager, &account).await?;
    let link = link(&app_handle, &agent_manager, &links, &account).await?;
    let order = if running {
        "start_account"
    } else {
        "stop_account"
    };
    link.order(json!({ "do": order, "steamId": steam_id }))
        .await
        .inspect_err(
            |e| tracing::warn!(steam_id, running, error = %e, "cloud: couldn't start or stop"),
        )?;
    if !running {
        agent_manager.other_side_stopped(username).await;
    }
    tracing::info!(steam_id, running, "cloud: started or stopped");
    Ok(link.state())
}

/// A code for connecting a phone. Works once, for a few minutes.
#[tauri::command]
pub async fn make_cloud_code(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    links: State<'_, CloudLinks>,
    account: GamesAccount,
) -> AppResult<Value> {
    let link = link(&app_handle, &agent_manager, &links, &account).await?;
    link.order(json!({ "do": "new_code" }))
        .await
        .inspect(|_| tracing::info!("cloud: made a code for connecting a phone"))
        .inspect_err(|e| tracing::warn!(error = %e, "cloud: couldn't make a code"))
}

/// Everything that can control this account's Cloud, this computer included.
#[tauri::command]
pub async fn get_cloud_devices(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    links: State<'_, CloudLinks>,
    account: GamesAccount,
) -> AppResult<Value> {
    let link = link(&app_handle, &agent_manager, &links, &account).await?;
    link.order(json!({ "do": "devices" })).await
}

#[tauri::command]
pub async fn remove_cloud_device(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    links: State<'_, CloudLinks>,
    account: GamesAccount,
    device: i64,
) -> AppResult<()> {
    let link = link(&app_handle, &agent_manager, &links, &account).await?;
    link.order(json!({ "do": "remove_device", "device": device }))
        .await
        .inspect(|_| tracing::info!(device, "cloud: device removed"))
        .inspect_err(|e| tracing::warn!(device, error = %e, "cloud: couldn't remove a device"))?;
    Ok(())
}

/// Runs one of SGI's own commands in the Cloud instead of here. `invoke.ts` decides which.
#[tauri::command]
pub async fn call_cloud(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    links: State<'_, CloudLinks>,
    account: GamesAccount,
    command: String,
    args: Value,
) -> AppResult<Value> {
    let link = link(&app_handle, &agent_manager, &links, &account).await?;
    link.connected().await;
    let order = json!({ "do": "call", "command": command, "args": args });
    link.order(order).await.map_err(|e| match e {
        // The code the command would have given here, which is what the pages know
        AppError::CloudRefused(code) => AppError::Agent(code),
        e => e,
    })
}

/// Adds what the Cloud did since the last time to this computer's history, which the leaderboard is counted from too.
#[tauri::command]
pub async fn collect_cloud_history(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    links: State<'_, CloudLinks>,
    account: GamesAccount,
) -> AppResult<()> {
    let (_, steam_id) = signed_in(&agent_manager, &account).await?;
    let link = link(&app_handle, &agent_manager, &links, &account).await?;
    let call = |command: &str, more: Value| {
        let mut args = json!({ "account": &account });
        if let (Some(args), Value::Object(more)) = (args.as_object_mut(), more) {
            args.extend(more);
        }
        link.order(json!({ "do": "call", "command": command, "args": args }))
    };
    // For whoever reports a problem. It isn't worth failing for
    if let Err(e) = log_problems(&app_handle, &steam_id, &call).await {
        tracing::warn!(steam_id, error = %e, "cloud: couldn't get its warnings");
    }
    let answer = call("collect_history", json!({})).await?;
    let parcel: Option<Parcel> =
        serde_json::from_value(answer).map_err(|e| AppError::Cloud(e.to_string()))?;
    let Some(parcel) = parcel else {
        return Ok(());
    };
    let id = parcel.id;
    on_disk({
        let (app_handle, steam_id) = (app_handle.clone(), steam_id.clone());
        move || history::receive(&app_handle, &steam_id, parcel)
    })
    .await
    .inspect_err(|e| tracing::warn!(steam_id, error = %e, "cloud: couldn't add what it did"))?;
    call("confirm_history", json!({ "id": id })).await?;
    tracing::info!(steam_id, "cloud: added what it did to the history");
    Ok(())
}

/// Writes what went wrong in the Cloud into this computer's log, each line once.
async fn log_problems<F: Future<Output = AppResult<Value>>>(
    app_handle: &AppHandle,
    steam_id: &str,
    call: &impl Fn(&str, Value) -> F,
) -> AppResult<()> {
    #[derive(serde::Deserialize)]
    struct Problem {
        id: u64,
        line: String,
    }
    let seen = platform::cache_dir(app_handle)?
        .join(steam_id)
        .join("cloud_log_seen");
    let after = std::fs::read_to_string(&seen)
        .ok()
        .and_then(|id| id.parse::<u64>().ok())
        .unwrap_or(0);
    let answer = call("get_problems", json!({ "after": after })).await?;
    let problems: Vec<Problem> =
        serde_json::from_value(answer).map_err(|e| AppError::Cloud(e.to_string()))?;
    for problem in &problems {
        tracing::warn!(steam_id, "cloud: in the Cloud: {}", problem.line);
    }
    if let Some(last) = problems.last() {
        if let Some(folder) = seen.parent() {
            let _ = std::fs::create_dir_all(folder);
        }
        let _ = std::fs::write(&seen, last.id.to_string());
    }
    Ok(())
}

async fn link(
    app_handle: &AppHandle,
    agent_manager: &AgentManager,
    links: &CloudLinks,
    account: &GamesAccount,
) -> AppResult<Arc<Link>> {
    let (username, steam_id) = signed_in(agent_manager, account).await?;
    let key = saved_key(&steam_id)
        .await?
        .ok_or_else(|| AppError::CloudRefused("not_joined".into()))?;
    Ok(links.open(app_handle, &AgentManager::key_for(username), key))
}

async fn signed_in<'a>(
    agent_manager: &AgentManager,
    account: &'a GamesAccount,
) -> AppResult<(&'a str, String)> {
    let GamesAccount::Agent { username } = account else {
        return Err(AppError::CloudRefused("steam_sign_in_only".into()));
    };
    Ok((username, agent_manager.steam_id(username).await?))
}

/// What the credential store said about each account, until SGI is closed. macOS asks the user for every read after an
/// update, so it's read once and a "Deny" counts too (`None`).
static KEYS: LazyLock<Mutex<HashMap<String, Option<Option<String>>>>> =
    LazyLock::new(Mutex::default);

async fn saved_key(steam_id: &str) -> AppResult<Option<String>> {
    // Held while it's read, so that whoever else needs it waits for the same answer
    let mut keys = KEYS.lock().await;
    match keys.get(steam_id) {
        Some(Some(key)) => return Ok(key.clone()),
        Some(None) => {
            return Err(AppError::CredentialStore("refused before".into()));
        }
        None => {}
    }
    let id = steam_id.to_string();
    let read = on_disk(move || credential_store::load_cloud_key(&id)).await;
    match &read {
        Ok(key) => {
            keys.insert(steam_id.to_string(), Some(key.clone()));
        }
        // Windows never asks anybody, so there it's worth trying again
        Err(_) if cfg!(not(windows)) => {
            keys.insert(steam_id.to_string(), None);
        }
        Err(_) => {}
    }
    read
}

async fn on_disk<T: Send + 'static>(
    work: impl FnOnce() -> AppResult<T> + Send + 'static,
) -> AppResult<T> {
    spawn_blocking(work)
        .await
        .map_err(|e| AppError::Cloud(e.to_string()))?
}
