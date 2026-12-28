use tauri::async_runtime::spawn_blocking;
use tauri::{AppHandle, State};

use super::Counts;
use crate::error::{AppError, AppResult};
use crate::games::commands::{resolve_steam_id, GamesAccount};
use crate::steam_agent::AgentManager;

/// What SGI did for the account today.
#[tauri::command]
pub async fn get_history_today(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<Counts> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    spawn_blocking(move || super::today(&app_handle, &steam_id))
        .await
        .map_err(|e| AppError::HistoryIo(e.to_string()))?
}
