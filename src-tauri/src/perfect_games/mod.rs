//! Games the account had 100% of that have since gained achievements.
//!
//! **Finding them** costs nothing extra: `games::achievement_progress` already compares each game's fresh
//! counts with the cached ones, and calls [`lost`] on every one that changed. So a game can only be found
//! if the app saw it at 100% before. With Local Sign-in the counts need the user's own Web API key.
//!
//! **What happens then** is `achievement_unlocker::settings::PerfectGames`: nothing, tell the user, or
//! unlock the new ones after a wait. [`commands::check_perfect_games`] does it. The frontend calls that
//! regularly for every signed-in account, because it knows who's signed in and shows the notification.

mod cache;
pub mod commands;

use crate::host::{AppHandle, Emitter};
use serde::{Deserialize, Serialize};

use crate::achievement_unlocker::settings::{self, PerfectGames};
use crate::error::AppResult;
use crate::games::{AchievementProgress, OwnedGame};
use crate::history::{self, Counts};

/// Emitted when games were found, so the frontend checks straight away. No payload.
pub const PERFECT_GAMES_CHANGED_EVENT: &str = "perfect-games-changed";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PerfectGame {
    pub app_id: u32,
    pub name: String,
    pub found_at_ms: i64,
    /// The user has been told. Only set once Steam confirmed there's something to unlock.
    #[serde(default)]
    pub announced: bool,
    /// Handed to the achievement unlocker, which only happens once: if the user stops it or takes the
    /// game out of the queue, that's their decision.
    #[serde(default)]
    pub queued: bool,
}

/// `game` if it was at 100% before these counts and isn't any more because it has more achievements.
/// Locking some in a finished game doesn't count.
pub fn lost(game: &OwnedGame, now: &AchievementProgress, now_ms: i64) -> Option<PerfectGame> {
    let (Some(unlocked), Some(total)) = (game.achievements_unlocked, game.achievements_total)
    else {
        return None;
    };
    let was_perfect = total > 0 && unlocked >= total;
    if !was_perfect || now.total <= total || now.unlocked >= now.total || now.unlocked < unlocked {
        return None;
    }
    Some(PerfectGame {
        app_id: game.app_id,
        name: game.name.clone().unwrap_or_else(|| game.app_id.to_string()),
        found_at_ms: now_ms,
        announced: false,
        queued: false,
    })
}

/// Remembers games [`lost`] just found, unless the user has this turned off.
pub async fn record(app_handle: &AppHandle, steam_id: &str, games: Vec<PerfectGame>) {
    if games.is_empty() {
        return;
    }
    if let Err(e) = try_record(app_handle, steam_id, games).await {
        tracing::warn!(steam_id, error = %e, "perfect games: couldn't save what was found");
    }
}

/// Counts an achievement the unlocker just unlocked if it was in a game this gave it.
pub async fn record_unlock(app_handle: &AppHandle, steam_id: &str, app_id: u32) {
    let is_ours = cache::read(app_handle, steam_id)
        .await
        .is_ok_and(|games| games.iter().any(|g| g.app_id == app_id && g.queued));
    if is_ours {
        let counts = Counts {
            auto_achievements: 1,
            ..Default::default()
        };
        history::record(app_handle, steam_id, Some(app_id), counts);
    }
}

async fn try_record(
    app_handle: &AppHandle,
    steam_id: &str,
    games: Vec<PerfectGame>,
) -> AppResult<()> {
    if settings::get(app_handle, steam_id).await?.perfect_games == PerfectGames::Off {
        return Ok(());
    }
    for game in &games {
        tracing::info!(steam_id, app_id = game.app_id, name = %game.name, "perfect games: new achievements, no longer 100%");
    }
    cache::update(app_handle, steam_id, |known| {
        known.retain(|old| !games.iter().any(|game| game.app_id == old.app_id));
        known.extend(games);
    })
    .await?;
    let _ = app_handle.emit(PERFECT_GAMES_CHANGED_EVENT, ());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn found(before: (Option<u32>, Option<u32>), now: (u32, u32)) -> bool {
        let game = OwnedGame {
            app_id: 400,
            name: Some("Portal".to_string()),
            playtime_forever_minutes: 0,
            rtime_last_played: 0,
            last_refund_eligible_purchase_unix_seconds: None,
            achievements_unlocked: before.0,
            achievements_total: before.1,
        };
        let now = AchievementProgress {
            app_id: 400,
            unlocked: now.0,
            total: now.1,
        };
        lost(&game, &now, 0).is_some()
    }

    #[test]
    fn finds_a_finished_game_that_gained_achievements() {
        assert!(found((Some(15), Some(15)), (15, 18)));
        assert!(found((Some(15), Some(15)), (16, 18)));
    }

    #[test]
    fn leaves_everything_else_alone() {
        for (before, now, why) in [
            ((Some(14), Some(15)), (14, 18), "wasn't finished"),
            ((Some(15), Some(15)), (12, 15), "the user locked some"),
            ((Some(15), Some(15)), (0, 18), "the user reset it"),
            ((Some(15), Some(15)), (18, 18), "already has the new ones"),
            ((Some(0), Some(0)), (0, 10), "had no achievements"),
            ((None, None), (15, 18), "never seen before"),
            ((Some(15), Some(15)), (12, 12), "lost some"),
        ] {
            assert!(!found(before, now), "{why}");
        }
    }
}
