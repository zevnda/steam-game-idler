use std::collections::BTreeMap;

use crate::host::async_runtime::spawn_blocking;
use crate::host::{AppHandle, State};
#[cfg(feature = "desktop")]
use tauri::image::Image;
#[cfg(feature = "desktop")]
use tauri::ipc::{InvokeBody, Request};
#[cfg(feature = "desktop")]
use tauri_plugin_clipboard_manager::ClipboardExt;
#[cfg(feature = "desktop")]
use tauri_plugin_dialog::DialogExt;

use super::stats::{self, Detail};
use super::Counts;
use crate::error::{AppError, AppResult};
use crate::games::commands::{resolve_steam_id, GamesAccount};
use crate::hidden_games;
use crate::plugins::host::PluginHost;
use crate::plugins::manifest::ProTier;
use crate::steam_agent::AgentManager;

#[cfg(feature = "desktop")]
const PNG_SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";

/// What SGI did for the account today.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_history_today(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<Counts> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    on_disk(move || super::today(&app_handle, &steam_id)).await
}

/// Every month's totals, keyed `2026-12`.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_history_totals(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<BTreeMap<String, Counts>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    on_disk(move || super::totals(&app_handle, &steam_id)).await
}

/// For the user's own computer, see [`super::outbox`].
#[cfg(not(feature = "desktop"))]
pub async fn collect_history(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<Option<super::Parcel>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    on_disk(move || super::collect(&app_handle, &steam_id)).await
}

#[cfg(not(feature = "desktop"))]
pub async fn confirm_history(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    id: i64,
) -> AppResult<()> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    on_disk(move || super::confirm(&app_handle, &steam_id, id)).await
}

/// The days and top games of a month, or of a whole year. Hidden games are left out of the games, but
/// still count towards the days.
///
/// LICENSE NOTICE (Elastic License 2.0): the detail is part of a PRO plan, so this is part of the license
/// key functionality, which the license forbids changing, disabling or circumventing.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_history_detail(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    plugin_host: State<'_, PluginHost>,
    account: GamesAccount,
    year: i32,
    month: Option<u32>,
) -> AppResult<Detail> {
    if plugin_host.tier() < Some(ProTier::Gamer) {
        return Ok(Detail::default());
    }
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let (app, id) = (app_handle.clone(), steam_id.clone());
    let days = on_disk(move || super::days(&app, &id, year, month)).await?;
    let games = stats::games(days.values());
    let games = hidden_games::cache::visible(&app_handle, &steam_id, games, |g| g.app_id).await?;
    Ok(Detail {
        game_count: games.len(),
        month_games: stats::month_games(&days, &games),
        games: stats::top_games(games),
        days: days
            .into_iter()
            .map(|(date, day)| (date, day.total))
            .collect(),
    })
}

/// Asks where to save a recap picture, which is the request's body, and saves it. `false` if the user
/// changed their mind. The dialog is opened here rather than by the page, so the page never gets to
/// choose what's written where.
#[cfg(feature = "desktop")]
#[tauri::command]
pub async fn save_recap(app_handle: AppHandle, request: Request<'_>) -> AppResult<bool> {
    let png = picture(&request)?;
    // Which card of the recap it is, so that saving several doesn't suggest the same name each time.
    let card: String = request
        .headers()
        .get("card")
        .and_then(|card| card.to_str().ok())
        .unwrap_or_default()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-')
        .collect();
    let file_name = format!("steam-game-idler-{card}.png");
    on_disk(move || {
        let Some(path) = app_handle
            .dialog()
            .file()
            .add_filter("PNG", &["png"])
            .set_file_name(file_name)
            .blocking_save_file()
        else {
            return Ok(false);
        };
        let path = path
            .into_path()
            .map_err(|e| AppError::HistoryIo(e.to_string()))?;
        std::fs::write(&path, png)
            .inspect_err(|e| tracing::warn!(error = %e, "history: couldn't save the recap"))
            .map_err(|e| AppError::HistoryIo(e.to_string()))?;
        tracing::info!("history: recap saved");
        Ok(true)
    })
    .await
}

/// Puts a recap picture on the clipboard. Not done by the page, because not every webview can.
#[cfg(feature = "desktop")]
#[tauri::command]
pub async fn copy_recap(app_handle: AppHandle, request: Request<'_>) -> AppResult<()> {
    let png = picture(&request)?;
    on_disk(move || {
        let image = Image::from_bytes(&png).map_err(|e| AppError::HistoryIo(e.to_string()))?;
        app_handle
            .clipboard()
            .write_image(&image)
            .map_err(|e| AppError::HistoryIo(e.to_string()))
    })
    .await
    .inspect(|()| tracing::info!("history: recap copied"))
    .inspect_err(|e| tracing::warn!(error = %e, "history: couldn't copy the recap"))
}

#[cfg(feature = "desktop")]
fn picture(request: &Request<'_>) -> AppResult<Vec<u8>> {
    match request.body() {
        InvokeBody::Raw(png) if png.starts_with(PNG_SIGNATURE) => Ok(png.clone()),
        _ => Err(AppError::HistoryIo("not a png".to_string())),
    }
}

async fn on_disk<T: Send + 'static>(
    work: impl FnOnce() -> AppResult<T> + Send + 'static,
) -> AppResult<T> {
    spawn_blocking(work)
        .await
        .map_err(|e| AppError::HistoryIo(e.to_string()))?
}
