//! The games to make a booster pack for every day, kept per account (resolved SteamID64).
//!
//! [`run`] is called regularly by the frontend, which knows who's signed in and has Gamer. Most calls do
//! nothing: each game remembers when it's worth asking Steam about it again.

use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::PathBuf;
use std::sync::LazyLock;
use std::time::Duration;

use crate::host::AppHandle;
use serde::{Deserialize, Serialize};
use tokio::sync::Mutex;

use crate::error::{AppError, AppResult};
use crate::fs_utils::atomic_write_json;
use crate::hidden_games;
use crate::platform;
use crate::steam_community::SteamCookies;

use super::boosters;
use super::runs::Outcome;

const FILE_NAME: &str = "booster_list.json";

/// Steam's wait between two packs of a game, with a minute to spare.
const NEXT_PACK: Duration = Duration::from_secs(24 * 60 * 60 + 60);
/// When to look again at a game whose pack couldn't be made, like when there weren't enough gems.
const TRY_AGAIN: Duration = Duration::from_secs(60 * 60);

static WRITE_LOCK: LazyLock<Mutex<()>> = LazyLock::new(|| Mutex::new(()));

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListedGame {
    pub app_id: u32,
    pub name: String,
    /// Steam doesn't have to be asked about it before this.
    #[serde(default)]
    pub next_check_ms: i64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct BoosterList {
    /// The first ones get the gems first.
    pub games: Vec<ListedGame>,
    /// Never goes below this many gems.
    pub keep_gems: u64,
}

fn io(error: impl ToString) -> AppError {
    AppError::BoostersFailed(error.to_string())
}

fn file_path(app_handle: &AppHandle, steam_id: &str) -> AppResult<PathBuf> {
    Ok(platform::cache_dir(app_handle)?
        .join(steam_id)
        .join(FILE_NAME))
}

fn read_unlocked(app_handle: &AppHandle, steam_id: &str) -> AppResult<BoosterList> {
    let path = file_path(app_handle, steam_id)?;
    if !path.exists() {
        return Ok(BoosterList::default());
    }
    let contents = fs::read_to_string(&path).map_err(io)?;
    match serde_json::from_str(&contents) {
        Ok(list) => Ok(list),
        Err(e) => {
            tracing::warn!(steam_id, error = %e, "boosters: booster_list.json failed to parse, resetting");
            write_unlocked(app_handle, steam_id, &BoosterList::default())?;
            Ok(BoosterList::default())
        }
    }
}

fn write_unlocked(app_handle: &AppHandle, steam_id: &str, list: &BoosterList) -> AppResult<()> {
    let path = file_path(app_handle, steam_id)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(io)?;
    }
    atomic_write_json(&path, list).map_err(io)
}

pub async fn read(app_handle: &AppHandle, steam_id: &str) -> AppResult<BoosterList> {
    let _guard = WRITE_LOCK.lock().await;
    read_unlocked(app_handle, steam_id)
}

/// Every game is worth asking about again after a change, since it may be about the gems.
pub async fn save(
    app_handle: &AppHandle,
    steam_id: &str,
    mut list: BoosterList,
) -> AppResult<BoosterList> {
    for game in &mut list.games {
        game.next_check_ms = 0;
    }
    let _guard = WRITE_LOCK.lock().await;
    write_unlocked(app_handle, steam_id, &list)?;
    let (games, keep_gems) = (list.games.len(), list.keep_gems);
    tracing::info!(steam_id, games, keep_gems, "boosters: daily list saved");
    Ok(list)
}

fn due(list: &BoosterList, hidden: &HashSet<u32>, now_ms: i64) -> Vec<u32> {
    list.games
        .iter()
        .filter(|game| game.next_check_ms <= now_ms && !hidden.contains(&game.app_id))
        .map(|game| game.app_id)
        .collect()
}

/// Whether [`run`] would do anything, to not look for the account's cookies when it wouldn't.
pub async fn is_due(app_handle: &AppHandle, steam_id: &str) -> AppResult<bool> {
    let list = read(app_handle, steam_id).await?;
    let hidden = hidden_games::cache::app_ids(app_handle, steam_id).await?;
    Ok(!due(&list, &hidden, chrono::Utc::now().timestamp_millis()).is_empty())
}

/// Makes today's packs for the games on the list, and returns how many it made.
pub async fn run(app_handle: &AppHandle, steam_id: &str, cookies: &SteamCookies) -> AppResult<u32> {
    let list = read(app_handle, steam_id).await?;
    let hidden = hidden_games::cache::app_ids(app_handle, steam_id).await?;
    let app_ids = due(&list, &hidden, chrono::Utc::now().timestamp_millis());
    if app_ids.is_empty() {
        return Ok(0);
    }
    let Some((results, games)) =
        boosters::make_daily(app_handle, steam_id, cookies, app_ids, list.keep_gems).await?
    else {
        return Ok(0);
    };

    let now_ms = chrono::Utc::now().timestamp_millis();
    let after = |wait: Duration| now_ms + wait.as_millis() as i64;
    let mut made = 0;
    let next_checks: HashMap<u32, i64> = results
        .iter()
        .map(|result| {
            let known = games
                .iter()
                .find(|game| game.app_id == result.app_id)
                .and_then(|game| game.available_at_ms);
            let next = match result.outcome {
                Outcome::Done(_) => {
                    made += 1;
                    after(NEXT_PACK)
                }
                _ => known.map_or(after(TRY_AGAIN), |at| at + 60_000),
            };
            (result.app_id, next)
        })
        .collect();
    // Read again, as the user may have changed the list in the meantime.
    let _guard = WRITE_LOCK.lock().await;
    let mut list = read_unlocked(app_handle, steam_id)?;
    for game in &mut list.games {
        if let Some(next) = next_checks.get(&game.app_id) {
            game.next_check_ms = *next;
        }
    }
    write_unlocked(app_handle, steam_id, &list)?;
    Ok(made)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn asks_only_about_games_that_can_be_ready() {
        let game = |app_id, next_check_ms| ListedGame {
            app_id,
            name: String::new(),
            next_check_ms,
        };
        let list = BoosterList {
            games: vec![game(3, 0), game(1, 2_000), game(2, 1_000)],
            keep_gems: 0,
        };
        let none = HashSet::new();
        assert_eq!(due(&list, &none, 1_000), [3, 2]);
        assert_eq!(due(&list, &HashSet::from([3]), 1_000), [2]);
        assert!(due(&BoosterList::default(), &none, 1_000).is_empty());
    }

    #[test]
    fn reads_a_list_without_the_newer_fields() {
        let list: BoosterList =
            serde_json::from_str(r#"{"games":[{"appId":440,"name":"TF2"}]}"#).unwrap();
        assert_eq!((list.games[0].next_check_ms, list.keep_gems), (0, 0));
    }
}
