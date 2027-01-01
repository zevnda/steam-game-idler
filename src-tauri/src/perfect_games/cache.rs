//! `perfect_games.json`, next to the account's other lists. Hidden games are left out of what's returned
//! and kept in the file, see `hidden_games`.

use std::fs;
use std::path::PathBuf;
use std::sync::LazyLock;

use crate::host::AppHandle;
use tokio::sync::Mutex;

use crate::error::{AppError, AppResult};
use crate::fs_utils::atomic_write_json;
use crate::hidden_games;
use crate::platform;

use super::PerfectGame;

const FILE_NAME: &str = "perfect_games.json";

static WRITE_LOCK: LazyLock<Mutex<()>> = LazyLock::new(|| Mutex::new(()));

fn file_path(app_handle: &AppHandle, steam_id: &str) -> AppResult<PathBuf> {
    Ok(platform::cache_dir(app_handle)?
        .join(steam_id)
        .join(FILE_NAME))
}

fn io_error(e: impl ToString) -> AppError {
    AppError::PerfectGamesIo(e.to_string())
}

fn read_unlocked(app_handle: &AppHandle, steam_id: &str) -> AppResult<Vec<PerfectGame>> {
    let path = file_path(app_handle, steam_id)?;
    if !path.exists() {
        return Ok(Vec::new());
    }
    let contents = fs::read_to_string(&path).map_err(io_error)?;
    Ok(serde_json::from_str(&contents).unwrap_or_else(|e| {
        tracing::warn!(steam_id, error = %e, "perfect games: file is damaged, starting over");
        Vec::new()
    }))
}

pub async fn read(app_handle: &AppHandle, steam_id: &str) -> AppResult<Vec<PerfectGame>> {
    let _guard = WRITE_LOCK.lock().await;
    let games = read_unlocked(app_handle, steam_id)?;
    hidden_games::cache::visible(app_handle, steam_id, games, |g| g.app_id).await
}

pub async fn update(
    app_handle: &AppHandle,
    steam_id: &str,
    change: impl FnOnce(&mut Vec<PerfectGame>),
) -> AppResult<()> {
    let _guard = WRITE_LOCK.lock().await;
    let before = read_unlocked(app_handle, steam_id)?;
    let mut games = before.clone();
    change(&mut games);
    if games == before {
        return Ok(());
    }
    let path = file_path(app_handle, steam_id)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(io_error)?;
    }
    atomic_write_json(&path, &games).map_err(io_error)
}
