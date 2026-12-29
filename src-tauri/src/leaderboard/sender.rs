//! Sends what was counted for the accounts that joined.

use std::time::{Duration, Instant};

use tauri::async_runtime::spawn_blocking;
use tauri::{AppHandle, Manager};

use super::client::{self, Update};
use super::{emit_changed, Leaderboard};
use crate::credential_store;
use crate::error::{AppError, AppResult};
use crate::history;
use crate::subscription::get_device_fingerprint;

/// How often to look for something to send.
const CHECK_EVERY: Duration = Duration::from_secs(10 * 60);
/// How often one account's scores are sent. The server is paid for by the project, and the board is about a month.
const SEND_EVERY: Duration = Duration::from_secs(3 * 60 * 60);
/// While somebody is looking at the leaderboard. It's only made again every ten minutes.
pub const SEND_SOON: Duration = Duration::from_secs(10 * 60);

/// Runs for as long as the app does.
pub async fn watch(app: AppHandle) {
    loop {
        // First, so that starting the app isn't held up and there's something to send.
        tokio::time::sleep(CHECK_EVERY).await;
        let joined = {
            let app = app.clone();
            on_disk(move || history::accounts_on_board(&app)).await
        };
        match joined {
            Ok(steam_ids) => {
                for steam_id in steam_ids {
                    // One account's trouble doesn't stop the others.
                    if let Err(e) = send(&app, &steam_id, SEND_EVERY).await {
                        tracing::warn!(steam_id, error = %e, "leaderboard: scores not sent, trying again later");
                    }
                }
            }
            Err(e) => {
                tracing::warn!(error = %e, "leaderboard: couldn't see which accounts joined")
            }
        }
    }
}

/// Sends the days that changed, unless that was done less than `every` ago.
pub async fn send(app: &AppHandle, steam_id: &str, every: Duration) -> AppResult<()> {
    let state = app.state::<Leaderboard>();
    {
        let mut sent = super::lock(&state.sent);
        if sent.get(steam_id).is_some_and(|at| at.elapsed() < every) {
            return Ok(());
        }
        // Before it's done, so that two can't be on their way at once. A failed one waits as long, which is kinder to
        // a server that's having trouble.
        sent.insert(steam_id.to_string(), Instant::now());
    }

    let (app_handle, id) = (app.clone(), steam_id.to_string());
    let (board, key) = on_disk(move || {
        let key = credential_store::load_leaderboard_key(&id)?;
        Ok((history::board(&app_handle, &id)?, key))
    })
    .await?;
    let Some(board) = board else {
        return Ok(());
    };
    let Some(key) = key else {
        // Removed from the credential store by something else. Without it nothing can be sent.
        tracing::warn!(
            steam_id,
            "leaderboard: the key is gone, the account has to join again"
        );
        return forget(app, steam_id).await;
    };
    let days = board.unsent();
    if days.is_empty() {
        // Nothing went out, so the wait doesn't start. Otherwise somebody who just joined, with nothing to send yet,
        // would only be on the board hours later.
        super::lock(&state.sent).remove(steam_id);
        return Ok(());
    }

    let license_key = super::lock(&state.license_key).clone();
    let device_fingerprint = license_key.as_ref().and(get_device_fingerprint().ok());
    let update = Update {
        days: &days,
        license_key,
        device_fingerprint,
    };
    match client::send_scores(&key, &update).await {
        Ok(()) => {
            tracing::info!(steam_id, days = days.len(), "leaderboard: scores sent");
            let (app, id) = (app.clone(), steam_id.to_string());
            on_disk(move || history::mark_board_sent(&app, &id, &days)).await
        }
        Err(AppError::LeaderboardRefused(code)) if code == "not_joined" => {
            tracing::info!(steam_id, "leaderboard: the account is no longer on it");
            forget(app, steam_id).await
        }
        Err(e) => Err(e),
    }
}

/// Stops counting and sending for an account on this computer.
pub async fn forget(app: &AppHandle, steam_id: &str) -> AppResult<()> {
    let (app_handle, id) = (app.clone(), steam_id.to_string());
    on_disk(move || {
        history::end_board(&app_handle, &id)?;
        credential_store::delete_leaderboard_key(&id)
    })
    .await?;
    super::lock(&app.state::<Leaderboard>().sent).remove(steam_id);
    emit_changed(app, steam_id);
    Ok(())
}

pub async fn on_disk<T: Send + 'static>(
    work: impl FnOnce() -> AppResult<T> + Send + 'static,
) -> AppResult<T> {
    spawn_blocking(work)
        .await
        .map_err(|e| AppError::HistoryIo(e.to_string()))?
}
