use std::collections::{HashMap, HashSet};
use std::sync::{LazyLock, Mutex, PoisonError};
use std::time::{Duration, Instant};

use crate::host::{AppHandle, State};

use crate::achievement_unlocker::settings::{self, PerfectGames};
use crate::achievement_unlocker::{self, AchievementUnlockerManager};
use crate::achievements::commands::fetch_achievements;
use crate::achievements::library_run::LibraryRunRegistry;
use crate::error::AppResult;
use crate::games::achievement_progress;
use crate::games::cache as games_cache;
use crate::games::commands::{resolve_steam_id, GamesAccount};
use crate::steam_agent::AgentManager;

use super::{cache, PerfectGame};

/// How often an app that's left running looks at the whole library again. Starting the app does too.
const LIBRARY_CHECK_INTERVAL: Duration = Duration::from_secs(12 * 60 * 60);

/// When each account's library was last looked at for this.
static LAST_LIBRARY_CHECK: LazyLock<Mutex<HashMap<String, Instant>>> =
    LazyLock::new(Default::default);

/// Games that used to be at 100%, leaving out any that are again.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_perfect_games(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<Vec<PerfectGame>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    forget_finished(&app_handle, &steam_id).await?;
    let mut games = cache::read(&app_handle, &steam_id).await?;
    games.retain(|game| game.announced);
    Ok(games)
}

/// Does what the account's `PerfectGames` setting says with the games that were found, and returns the
/// ones the user hasn't been told about yet.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn check_perfect_games(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    unlocker_manager: State<'_, AchievementUnlockerManager>,
    library_runs: State<'_, LibraryRunRegistry>,
    account: GamesAccount,
) -> AppResult<Vec<PerfectGame>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let action = settings::get(&app_handle, &steam_id).await?.perfect_games;
    if action == PerfectGames::Off {
        return Ok(Vec::new());
    }
    if is_library_check_due(&steam_id) {
        let app_ids: Vec<u32> = games_cache::read(&app_handle, &steam_id)?
            .iter()
            .map(|game| game.app_id)
            .collect();
        achievement_progress::schedule_refresh(&app_handle, &account, app_ids);
    }

    forget_finished(&app_handle, &steam_id).await?;
    let found = confirm_new(&app_handle, &agent_manager, &account, &steam_id).await?;

    if let Some(wait) = action.unlocks_after() {
        let now_ms = chrono::Utc::now().timestamp_millis();
        let due: Vec<PerfectGame> = cache::read(&app_handle, &steam_id)
            .await?
            .into_iter()
            .filter(|game| {
                game.announced
                    && !game.queued
                    && now_ms - game.found_at_ms >= wait.as_millis() as i64
            })
            .collect();
        for game in due {
            achievement_unlocker::commands::unlock_only(
                &app_handle,
                &unlocker_manager,
                &library_runs,
                &account,
                &steam_id,
                game.app_id,
                &game.name,
            )
            .await?;
            cache::update(&app_handle, &steam_id, |games| {
                for known in games.iter_mut().filter(|g| g.app_id == game.app_id) {
                    known.queued = true;
                }
            })
            .await?;
            tracing::info!(steam_id, app_id = game.app_id, name = %game.name, "perfect games: unlocking the new achievements");
        }
    }
    Ok(found)
}

/// Asks Steam whether each new find really has something to unlock. A DLC the account doesn't own adds
/// to the count too, and so do achievements only the game's own server can set.
async fn confirm_new(
    app_handle: &AppHandle,
    agent_manager: &AgentManager,
    account: &GamesAccount,
    steam_id: &str,
) -> AppResult<Vec<PerfectGame>> {
    let mut confirmed = Vec::new();
    let mut nothing_to_unlock = HashSet::new();
    for game in cache::read(app_handle, steam_id).await? {
        if game.announced {
            continue;
        }
        match fetch_achievements(agent_manager, account, game.app_id).await {
            Ok(data) => {
                let unowned_dlc = data.unowned_dlc_group_ids();
                let can_unlock = data.achievements.iter().any(|a| {
                    !a.achieved && !a.protected_achievement && !a.is_unlock_blocked(&unowned_dlc)
                });
                if can_unlock {
                    confirmed.push(game);
                } else {
                    tracing::info!(
                        steam_id,
                        app_id = game.app_id,
                        "perfect games: none of the new achievements can be unlocked, ignoring"
                    );
                    nothing_to_unlock.insert(game.app_id);
                }
            }
            Err(e) => {
                tracing::warn!(steam_id, app_id = game.app_id, error = %e, "perfect games: couldn't look at the new achievements, trying again later")
            }
        }
    }
    cache::update(app_handle, steam_id, |games| {
        games.retain(|game| !nothing_to_unlock.contains(&game.app_id));
        for game in games.iter_mut() {
            game.announced |= confirmed.iter().any(|c| c.app_id == game.app_id);
        }
    })
    .await?;
    Ok(confirmed)
}

async fn forget_finished(app_handle: &AppHandle, steam_id: &str) -> AppResult<()> {
    let finished: HashSet<u32> = games_cache::read(app_handle, steam_id)?
        .iter()
        .filter(|game| {
            game.achievements_total.is_some_and(|total| total > 0)
                && game.achievements_unlocked >= game.achievements_total
        })
        .map(|game| game.app_id)
        .collect();
    cache::update(app_handle, steam_id, |games| {
        games.retain(|game| !finished.contains(&game.app_id))
    })
    .await
}

fn is_library_check_due(steam_id: &str) -> bool {
    let mut last = LAST_LIBRARY_CHECK
        .lock()
        .unwrap_or_else(PoisonError::into_inner);
    // The first call is right after launch, when the games list has just been refreshed anyway.
    let since = last
        .entry(steam_id.to_string())
        .or_insert_with(Instant::now);
    if since.elapsed() < LIBRARY_CHECK_INTERVAL {
        return false;
    }
    *since = Instant::now();
    true
}
