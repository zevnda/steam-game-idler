//! When each game's next achievement is due, kept in a file so that it outlives the session.
//!
//! Every session unlocks its first achievement after a few seconds, which is right when the user presses Start. It isn't
//! when the unlocker only carries on: after the account moved between this computer and SGI Cloud, after the Cloud was
//! restarted, or when Steam was gone for a moment. Achievements that should be an hour apart would come within seconds
//! then. Those wait for the time that was planned already.
//!
//! The file moves along with the account, see `setup::FILES`.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::LazyLock;

use serde::{Deserialize, Serialize};
use tokio::sync::Mutex;

use crate::fs_utils::atomic_write_json;
use crate::host::AppHandle;
use crate::platform;

const FILE_NAME: &str = "achievement_unlocker_pacing.json";

static LOCK: LazyLock<Mutex<()>> = LazyLock::new(Mutex::default);

#[derive(Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
struct Pacing {
    /// In milliseconds since 1970, by game.
    due_at_ms: BTreeMap<u32, i64>,
}

fn path(app_handle: &AppHandle, steam_id: &str) -> Option<PathBuf> {
    let dir = platform::cache_dir(app_handle).ok()?;
    Some(dir.join(steam_id).join(FILE_NAME))
}

/// A missing or damaged file only means that nothing is planned.
fn read(path: &Path) -> Pacing {
    fs::read_to_string(path)
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

/// Losing this costs one unlock that comes too early, so it never stops a session.
async fn change(app_handle: &AppHandle, steam_id: &str, edit: impl FnOnce(&mut Pacing)) {
    let Some(path) = path(app_handle, steam_id) else {
        return;
    };
    let _guard = LOCK.lock().await;
    let mut pacing = read(&path);
    edit(&mut pacing);
    let written = path
        .parent()
        .map_or(Ok(()), fs::create_dir_all)
        .map_err(|e| e.to_string())
        .and_then(|()| atomic_write_json(&path, &pacing).map_err(|e| e.to_string()));
    if let Err(error) = written {
        tracing::warn!(
            steam_id,
            error,
            "achievement unlocker: couldn't save when the next one is due"
        );
    }
}

/// The next achievement of this game comes in `wait_ms`.
pub async fn plan(app_handle: &AppHandle, steam_id: &str, app_id: u32, wait_ms: u64) {
    let due = chrono::Utc::now().timestamp_millis() + wait_ms as i64;
    change(app_handle, steam_id, |pacing| {
        pacing.due_at_ms.insert(app_id, due);
    })
    .await;
}

/// Done with this game.
pub async fn forget(app_handle: &AppHandle, steam_id: &str, app_id: u32) {
    change(app_handle, steam_id, |pacing| {
        pacing.due_at_ms.remove(&app_id);
    })
    .await;
}

/// The user starts anew.
pub async fn forget_all(app_handle: &AppHandle, steam_id: &str) {
    change(app_handle, steam_id, |pacing| pacing.due_at_ms.clear()).await;
}

/// How long this game's next achievement still has to wait. `None` when nothing was planned, and 0 when its time has
/// passed.
pub async fn remaining_ms(app_handle: &AppHandle, steam_id: &str, app_id: u32) -> Option<u64> {
    let path = path(app_handle, steam_id)?;
    let _guard = LOCK.lock().await;
    remaining(&read(&path), app_id, chrono::Utc::now().timestamp_millis())
}

fn remaining(pacing: &Pacing, app_id: u32, now_ms: i64) -> Option<u64> {
    let due = pacing.due_at_ms.get(&app_id)?;
    Some(due.saturating_sub(now_ms).max(0) as u64)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn waits_for_what_was_planned() {
        let pacing = Pacing {
            due_at_ms: BTreeMap::from([(480, 90_000), (730, 10_000)]),
        };
        assert_eq!(remaining(&pacing, 480, 30_000), Some(60_000));
        assert_eq!(remaining(&pacing, 730, 30_000), Some(0));
        assert_eq!(remaining(&pacing, 570, 30_000), None);
    }

    #[test]
    fn a_damaged_file_plans_nothing() {
        let path = std::env::temp_dir().join(format!("sgi-pacing-{}.json", std::process::id()));
        assert_eq!(read(&path), Pacing::default());
        fs::write(&path, "{\"dueAtMs\": 5").unwrap();
        assert_eq!(read(&path), Pacing::default());
        fs::write(&path, r#"{"dueAtMs":{"480":5}}"#).unwrap();
        assert_eq!(read(&path).due_at_ms, BTreeMap::from([(480, 5)]));
        fs::remove_file(path).unwrap();
    }
}
