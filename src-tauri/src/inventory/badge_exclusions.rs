//! Badges the user has chosen to leave out of "Craft all", kept per account (resolved SteamID64)
//! so the review list starts with them unticked next time. Only a default for that list - the user
//! can still tick an excluded badge for one run, and crafting a single badge ignores this entirely.
//!
//! Own file (`badge_craft_exclusions.json`) rather than a field on `InventorySettings`: the
//! Settings tab saves that struct whole from its own copy, which would wipe a list edited from the
//! Badges tab in the meantime. Same file layout and locking as `card_farming::whitelist`, and a
//! file that fails to parse self-heals to an empty list like every settings module here.

use std::fs;
use std::path::PathBuf;
use std::sync::LazyLock;

use crate::host::AppHandle;
use serde::{Deserialize, Serialize};
use tokio::sync::Mutex;

use crate::error::{AppError, AppResult};
use crate::fs_utils::atomic_write_json;
use crate::platform;

const FILE_NAME: &str = "badge_craft_exclusions.json";

static WRITE_LOCK: LazyLock<Mutex<()>> = LazyLock::new(|| Mutex::new(()));

/// One badge - a game's regular and foil badges are separate entries.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BadgeKey {
    pub app_id: u32,
    pub foil: bool,
}

#[derive(Debug, Default, Serialize, Deserialize)]
struct CachedExclusions {
    #[serde(default)]
    excluded: Vec<BadgeKey>,
}

fn file_path(app_handle: &AppHandle, steam_id: &str) -> AppResult<PathBuf> {
    Ok(platform::cache_dir(app_handle)?
        .join(steam_id)
        .join(FILE_NAME))
}

fn read_unlocked(app_handle: &AppHandle, steam_id: &str) -> AppResult<Vec<BadgeKey>> {
    let path = file_path(app_handle, steam_id)?;
    if !path.exists() {
        return Ok(Vec::new());
    }
    let contents =
        fs::read_to_string(&path).map_err(|e| AppError::BadgeExclusionsIo(e.to_string()))?;
    if contents.trim().is_empty() {
        return Ok(Vec::new());
    }
    match serde_json::from_str::<CachedExclusions>(&contents) {
        Ok(cached) => Ok(cached.excluded),
        Err(e) => {
            tracing::warn!(
                steam_id,
                error = %e,
                "inventory: badge_craft_exclusions.json failed to parse, resetting"
            );
            write_unlocked(app_handle, steam_id, &[])?;
            Ok(Vec::new())
        }
    }
}

fn write_unlocked(app_handle: &AppHandle, steam_id: &str, excluded: &[BadgeKey]) -> AppResult<()> {
    let path = file_path(app_handle, steam_id)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| AppError::BadgeExclusionsIo(e.to_string()))?;
    }
    atomic_write_json(
        &path,
        &CachedExclusions {
            excluded: excluded.to_vec(),
        },
    )
    .map_err(|e| AppError::BadgeExclusionsIo(e.to_string()))
}

pub async fn read(app_handle: &AppHandle, steam_id: &str) -> AppResult<Vec<BadgeKey>> {
    let _guard = WRITE_LOCK.lock().await;
    read_unlocked(app_handle, steam_id)
}

/// Adds or removes one badge (idempotent either way) and returns the full resulting list.
pub async fn set_excluded(
    app_handle: &AppHandle,
    steam_id: &str,
    badge: BadgeKey,
    excluded: bool,
) -> AppResult<Vec<BadgeKey>> {
    let _guard = WRITE_LOCK.lock().await;
    let mut list = read_unlocked(app_handle, steam_id)?;
    let present = list.contains(&badge);
    if excluded && !present {
        list.push(badge);
    } else if !excluded && present {
        list.retain(|key| *key != badge);
    } else {
        return Ok(list);
    }
    write_unlocked(app_handle, steam_id, &list)?;
    Ok(list)
}
