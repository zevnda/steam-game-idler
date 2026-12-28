use std::time::{Duration, Instant};

use chrono::{DateTime, NaiveDate, Utc};
use serde::Serialize;
use tauri::{AppHandle, State};

use super::client::{self, Which};
use super::sender::{self, on_disk, SEND_SOON};
use super::{emit_changed, join, lock, Boards, Leaderboard};
use crate::credential_store;
use crate::error::{AppError, AppResult};
use crate::games::commands::{resolve_steam_id, GamesAccount};
use crate::history;
use crate::steam_agent::AgentManager;

/// The server makes them again every ten minutes.
const FRESH_FOR: Duration = Duration::from_secs(2 * 60);

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Membership {
    /// What the boards call this account, if it joined on this computer.
    id: Option<String>,
}

/// The boards by name. Everybody can look, joined or not, and nothing about the user is sent for it.
///
/// Each request counts towards what the server may do in a day, so it's one for all of them, and after that only the ones
/// that change until the day is over.
#[tauri::command]
pub async fn get_leaderboards(leaderboard: State<'_, Leaderboard>) -> AppResult<Boards> {
    let known = lock(&leaderboard.boards).clone();
    let which = match &known {
        Some((at, boards)) if at.elapsed() < FRESH_FOR => return Ok(boards.clone()),
        Some((_, boards)) if were_made_on(boards, Utc::now().date_naive()) => Which::Changing,
        _ => Which::All,
    };
    let new = client::boards(which)
        .await
        .inspect_err(|e| tracing::warn!(error = %e, "leaderboard: couldn't get the boards"))?;
    let mut boards = match (which, known) {
        (Which::Changing, Some((_, boards))) => boards,
        _ => Boards::new(),
    };
    boards.extend(new);
    *lock(&leaderboard.boards) = Some((Instant::now(), boards.clone()));
    Ok(boards)
}

/// Whether last month's board, and with it yesterday's, is from this day. The server makes new ones when a day starts.
fn were_made_on(boards: &Boards, day: NaiveDate) -> bool {
    boards
        .get("last")
        .and_then(|board| board.get("madeAt")?.as_i64())
        .and_then(DateTime::from_timestamp_millis)
        .is_some_and(|at| at.date_naive() == day)
}

/// Whether the account is on the leaderboard. Also sends its scores if that's been a while, since somebody is looking.
#[tauri::command]
pub async fn get_leaderboard_membership(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<Membership> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let (app, id) = (app_handle.clone(), steam_id.clone());
    let board = on_disk(move || history::board(&app, &id)).await?;
    if board.is_some() {
        tauri::async_runtime::spawn(async move {
            if let Err(e) = sender::send(&app_handle, &steam_id, SEND_SOON).await {
                tracing::warn!(steam_id, error = %e, "leaderboard: scores not sent, trying again later");
            }
        });
    }
    Ok(Membership {
        id: board.map(|board| board.id),
    })
}

/// Puts the account on the leaderboard. The user agreed to that by pressing the button.
#[tauri::command]
pub async fn join_leaderboard(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<Membership> {
    let GamesAccount::Agent { username } = &account else {
        return Err(AppError::LeaderboardRefused("steam_sign_in_only".into()));
    };
    let steam_id = agent_manager.steam_id(username).await?;
    let joined = join::join(&agent_manager, username, &steam_id)
        .await
        .inspect_err(|e| tracing::warn!(steam_id, error = %e, "leaderboard: couldn't join"))?;

    let (app, id, board_id) = (app_handle.clone(), steam_id.clone(), joined.id.clone());
    on_disk(move || {
        credential_store::save_leaderboard_key(&id, &joined.key)?;
        history::start_board(&app, &id, board_id)
    })
    .await
    .inspect_err(
        |e| tracing::warn!(steam_id, error = %e, "leaderboard: joined, but couldn't save it"),
    )?;
    tracing::info!(steam_id, "leaderboard: joined");
    emit_changed(&app_handle, &steam_id);
    Ok(Membership {
        id: Some(joined.id),
    })
}

/// Deletes everything the server has about the account. What's on this computer stays.
#[tauri::command]
pub async fn leave_leaderboard(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    leaderboard: State<'_, Leaderboard>,
    account: GamesAccount,
) -> AppResult<()> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let id = steam_id.clone();
    if let Some(key) = on_disk(move || credential_store::load_leaderboard_key(&id)).await? {
        match client::leave(&key).await {
            Ok(()) => {}
            // Already left on another computer.
            Err(AppError::LeaderboardRefused(code)) if code == "not_joined" => {}
            Err(e) => {
                tracing::warn!(steam_id, error = %e, "leaderboard: couldn't leave");
                return Err(e);
            }
        }
    }
    // They're still in the copies kept here.
    *lock(&leaderboard.boards) = None;
    sender::forget(&app_handle, &steam_id).await?;
    tracing::info!(steam_id, "leaderboard: left");
    Ok(())
}

/// Tells the backend which license key is in use, if any.
#[tauri::command]
pub fn set_leaderboard_license(leaderboard: State<'_, Leaderboard>, license_key: Option<String>) {
    *lock(&leaderboard.license_key) = license_key.filter(|key| !key.is_empty());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_new_day_needs_all_the_boards_again() {
        let day = |text: &str| text.parse().unwrap();
        // 2026-12-29, 23:59:59 UTC
        let boards = Boards::from([(
            "last".to_string(),
            serde_json::json!({ "madeAt": 1_798_588_799_000_i64 }),
        )]);
        assert!(were_made_on(&boards, day("2026-12-29")));
        assert!(!were_made_on(&boards, day("2026-12-30")));
        assert!(!were_made_on(&Boards::new(), day("2026-12-29")));
    }
}
