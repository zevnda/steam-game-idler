use crate::host::{AppHandle, State};

use crate::error::AppResult;
use crate::games::commands::{resolve_steam_id, GamesAccount};
use crate::idling::IdleSetResult;
use crate::local_steam::commands::require_steam_running;
use crate::max_playtime;
use crate::steam_agent::AgentManager;

use super::rotation::{self, AutoIdleRuntime};
use super::settings::{self, AutoIdleSettings};
use super::{cache, AutoIdleEntry};

#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_auto_idle_list(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<Vec<AutoIdleEntry>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    cache::read(&app_handle, &steam_id).await
}

#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn add_to_auto_idle_list(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    game: AutoIdleEntry,
) -> AppResult<Vec<AutoIdleEntry>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    cache::add(&app_handle, &steam_id, game).await
}

#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn remove_from_auto_idle_list(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    app_id: u32,
) -> AppResult<Vec<AutoIdleEntry>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    cache::remove(&app_handle, &steam_id, app_id).await
}

/// Bulk-replaces the queue order - used after drag-reorder. Mirrors
/// `favorites::commands::set_favorites_order`.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn set_auto_idle_list_order(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    games: Vec<AutoIdleEntry>,
) -> AppResult<Vec<AutoIdleEntry>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    cache::set_order(&app_handle, &steam_id, games).await
}

#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn set_auto_idle_enabled(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    app_id: u32,
    enabled: bool,
) -> AppResult<Vec<AutoIdleEntry>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    cache::update(&app_handle, &steam_id, app_id, |game| {
        game.enabled = enabled
    })
    .await
}

/// Pins a game so it keeps idling while the rest rotate, or unpins it. A running rotation picks it up
/// at its next pass, like every other change to the queue.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn set_auto_idle_pinned(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    app_id: u32,
    pinned: bool,
) -> AppResult<Vec<AutoIdleEntry>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let list = cache::update(&app_handle, &steam_id, app_id, |game| game.pinned = pinned).await?;
    tracing::info!(steam_id, app_id, pinned, "auto-idle: changed pinned game");
    Ok(list)
}

/// Bulk-adds games to the end of the queue - backs the "Add all" button. Games already at or
/// over their max playtime are left out: a start would only remove them from the queue again (see
/// `rotation`'s doc comment), so adding them would just make the queue shrink on its own.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn add_many_to_auto_idle_list(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    games: Vec<AutoIdleEntry>,
) -> AppResult<Vec<AutoIdleEntry>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let caps = max_playtime::settings::snapshot(&app_handle, &steam_id).await?;
    let playtime = rotation::owned_playtime(&app_handle, &steam_id);
    let requested = games.len();
    let games: Vec<AutoIdleEntry> = games
        .into_iter()
        .filter(|g| !caps.is_over_cap(g.app_id, playtime.get(&g.app_id).copied().unwrap_or(0)))
        .collect();
    let skipped_over_cap = requested - games.len();
    let result = cache::add_many(&app_handle, &steam_id, games).await;
    match &result {
        Ok(list) => tracing::info!(
            steam_id,
            requested,
            skipped_over_cap,
            queued = list.len(),
            "auto-idle: added games to the queue in bulk"
        ),
        Err(e) => tracing::warn!(steam_id, error = %e.code(), "auto-idle: bulk add failed"),
    }
    result
}

/// Starts auto-idle for `account`: claims the first batch of the queue under the `"auto_idle"`
/// owner and, when rotation is on, starts rotating - see `rotation`'s module doc comment.
/// Callable both as a Tauri command (app-startup via `useAutoIdleStartup`, and the "Start Now"
/// button) and directly from Rust (`achievement_unlocker::manager`'s and `card_farming::manager`'s
/// `"autoIdle"` next-task chains).
///
/// **No hand-rolled retry loop**, unlike `main`'s `startAutoIdleGamesImpl` - `IdlingManager::
/// set_games`'s diff-based reconciliation already leaves already-idling overlapping games
/// untouched and naturally retries a previously-failed target on the next call (a failed target is
/// never tracked, so it's still "desired but not yet running" next time), so a single call here is
/// enough.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn start_auto_idle_games(
    app_handle: AppHandle,
    runtime: State<'_, AutoIdleRuntime>,
    account: GamesAccount,
) -> AppResult<IdleSetResult> {
    if matches!(account, GamesAccount::Local { .. }) {
        require_steam_running()?;
    }
    runtime.start(&app_handle, &account).await
}

/// Whether auto-idle is running for `account` - see `AutoIdleRuntime::is_running`. Stopping it goes
/// through `idling::commands::stop_owner_idling`, the same command the Idling page uses.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_auto_idle_running(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    runtime: State<'_, AutoIdleRuntime>,
    account: GamesAccount,
) -> AppResult<bool> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    runtime.is_running(&app_handle, &steam_id, &account).await
}

#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_auto_idle_settings(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<AutoIdleSettings> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    settings::get(&app_handle, &steam_id).await
}

/// Saves the account's auto-idle settings and applies them to a run that's already going (see
/// `AutoIdleRuntime::settings_changed`).
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn set_auto_idle_settings(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    runtime: State<'_, AutoIdleRuntime>,
    account: GamesAccount,
    settings: AutoIdleSettings,
) -> AppResult<AutoIdleSettings> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let saved = match settings::set(&app_handle, &steam_id, settings).await {
        Ok(saved) => saved,
        Err(e) => {
            tracing::warn!(steam_id, error = %e.code(), "auto-idle: failed to save settings");
            return Err(e);
        }
    };
    tracing::info!(
        steam_id,
        rotation_interval_minutes = saved.rotation_interval_minutes,
        least_played_first = saved.least_played_first,
        "auto-idle: settings saved"
    );
    runtime
        .settings_changed(&app_handle, &steam_id, &account, saved.rotation_interval())
        .await;
    Ok(saved)
}
