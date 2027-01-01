//! Takes the place of `free_game_claim` in a build without a window. Only Local Sign-in uses it, which
//! can't exist there.

use crate::error::{AppError, AppResult};
use crate::free_games::FreeGameClaimOutcome;
use crate::host::AppHandle;

fn no_window<T>() -> AppResult<T> {
    Err(AppError::SteamCommunitySessionFailed(
        "there is no window to sign in with".to_string(),
    ))
}

pub async fn ensure_store_session(_: &AppHandle, _: &str) -> AppResult<()> {
    no_window()
}

pub async fn clear_session(_: &AppHandle, _: &str) -> AppResult<()> {
    Ok(())
}

pub async fn claim(_: &AppHandle, _: &str, _: u32, _: bool) -> AppResult<FreeGameClaimOutcome> {
    no_window()
}
