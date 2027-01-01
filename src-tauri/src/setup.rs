//! An account's lists and settings as one package, for moving it between this computer and SGI Cloud. Whichever side
//! the account runs on has the real ones, so a package replaces what's there and never merges. Only what automation
//! needs goes along: nothing here is a sign-in, a cookie or a cache.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::error::{AppError, AppResult};
use crate::fs_utils::atomic_write_json;
use crate::host::AppHandle;
use crate::platform;

/// The names are part of what the app and the server say to each other, so only ever add to these.
const FILES: [&str; 13] = [
    "card_farming_settings",
    "card_farming_whitelist",
    "card_farming_blacklist",
    "achievement_unlocker_settings",
    "achievement_unlocker_queue",
    "achievement_unlocker_pacing",
    "auto_idle_settings",
    "auto_idle",
    "idling_settings",
    "max_playtime_settings",
    "hidden_games",
    "free_games_settings",
    "perfect_games",
];
const ORDER_DIR: &str = "achievement_order";

/// Made when a package was put in place. The Cloud only gives one back when it has this: without it, its files are the
/// empty ones of an account that never got its own, which would wipe the user's. Holds the package's [`Setup::mark`].
const RECEIVED: &str = "setup_received";

#[derive(Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Setup {
    /// Whole files by name. A missing one was never made, so it's all defaults.
    files: BTreeMap<String, Value>,
    /// The achievement orders, by game.
    #[serde(default)]
    orders: BTreeMap<u32, Value>,
    /// New for every package a computer hands to the Cloud. A computer whose last one has another mark than the Cloud's
    /// doesn't have the newest lists: another computer handed its own over since.
    #[serde(default)]
    mark: Option<String>,
}

fn failed(e: impl std::fmt::Display) -> AppError {
    AppError::SetupIo(e.to_string())
}

fn account_dir(app_handle: &AppHandle, steam_id: &str) -> AppResult<PathBuf> {
    Ok(platform::cache_dir(app_handle)?.join(steam_id))
}

/// `None` for a file that isn't there, and for one that's damaged: every feature starts over from defaults then too.
fn read(path: &Path) -> AppResult<Option<Value>> {
    match fs::read_to_string(path) {
        Ok(text) => Ok(serde_json::from_str(&text).ok()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(failed(e)),
    }
}

fn collect(dir: &Path) -> AppResult<Setup> {
    let mut setup = Setup::default();
    for name in FILES {
        if let Some(value) = read(&dir.join(format!("{name}.json")))? {
            setup.files.insert(name.to_string(), value);
        }
    }
    if let Ok(entries) = fs::read_dir(dir.join(ORDER_DIR)) {
        for path in entries.flatten().map(|entry| entry.path()) {
            let app_id = path
                .file_stem()
                .and_then(|name| name.to_str()?.parse().ok());
            let is_json = path
                .extension()
                .is_some_and(|extension| extension == "json");
            if let (Some(app_id), true) = (app_id, is_json) {
                if let Some(order) = read(&path)? {
                    setup.orders.insert(app_id, order);
                }
            }
        }
    }
    Ok(setup)
}

fn put(dir: &Path, setup: &Setup) -> AppResult<()> {
    // The package comes from another computer. Its names are only compared, never used for a path
    let is_known = |name: &String| FILES.contains(&name.as_str());
    if !setup
        .files
        .values()
        .chain(setup.orders.values())
        .all(Value::is_object)
    {
        return Err(failed("not a setup"));
    }
    if let Some(unknown) = setup.files.keys().find(|name| !is_known(name)) {
        tracing::warn!(
            unknown,
            "setup: left out something this version doesn't know"
        );
    }
    let orders = dir.join(ORDER_DIR);
    fs::create_dir_all(&orders).map_err(failed)?;
    for name in FILES {
        let path = dir.join(format!("{name}.json"));
        match setup.files.get(name) {
            Some(value) => atomic_write_json(&path, value).map_err(failed)?,
            None => remove(&path)?,
        }
    }
    for app_id in collect(dir)?.orders.keys() {
        if !setup.orders.contains_key(app_id) {
            remove(&orders.join(format!("{app_id}.json")))?;
        }
    }
    for (app_id, order) in &setup.orders {
        atomic_write_json(&orders.join(format!("{app_id}.json")), order).map_err(failed)?;
    }
    fs::write(
        dir.join(RECEIVED),
        setup.mark.as_deref().unwrap_or_default(),
    )
    .map_err(failed)
}

fn mark(dir: &Path) -> Option<String> {
    let mark = fs::read_to_string(dir.join(RECEIVED)).ok()?;
    (!mark.is_empty()).then_some(mark)
}

fn remove(path: &Path) -> AppResult<()> {
    match fs::remove_file(path) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(failed(e)),
        _ => Ok(()),
    }
}

/// The schedule of the Achievement Unlocker is in the user's own time, which the server has to be told.
#[cfg(not(feature = "desktop"))]
pub mod time_zone {
    use super::*;

    const FILE: &str = "time_zone";

    fn is_name(name: &str) -> bool {
        (1..=64).contains(&name.len())
            && !name.starts_with('/')
            && name
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"/_+-".contains(&b))
    }

    /// `chrono::Local` looks at `TZ` again all the time, so this counts from now on.
    pub fn set(app_handle: &AppHandle, name: &str) -> AppResult<()> {
        if !is_name(name) {
            return Err(failed("not a time zone"));
        }
        std::env::set_var("TZ", name);
        let dir = platform::cache_dir(app_handle)?;
        fs::create_dir_all(&dir).map_err(failed)?;
        fs::write(dir.join(FILE), name).map_err(failed)
    }

    /// After a restart.
    pub fn restore(app_handle: &AppHandle) {
        let saved = platform::cache_dir(app_handle)
            .ok()
            .and_then(|dir| fs::read_to_string(dir.join(FILE)).ok());
        if let Some(name) = saved.filter(|name| is_name(name)) {
            std::env::set_var("TZ", name);
        }
    }

    #[cfg(test)]
    mod tests {
        use super::is_name;

        /// What the unlocker's schedule goes by. Other systems don't use `TZ` like this, and the server is Linux.
        #[cfg(target_os = "linux")]
        #[test]
        fn local_time_follows_the_users_time_zone() {
            use chrono::{Local, TimeZone};
            let app = crate::host::AppHandle::new(std::env::temp_dir(), |_, _| {});
            let hour = || {
                let noon = chrono::Utc.with_ymd_and_hms(2027, 1, 1, 12, 0, 0).unwrap();
                // chrono looks at `TZ` again once a second at most
                std::thread::sleep(std::time::Duration::from_millis(1100));
                noon.with_timezone(&Local).format("%H:%M").to_string()
            };
            super::set(&app, "Australia/Sydney").unwrap();
            assert_eq!(hour(), "23:00");
            super::set(&app, "Asia/Kolkata").unwrap();
            assert_eq!(hour(), "17:30");
        }

        #[test]
        fn only_names_are_time_zones() {
            for name in [
                "Australia/Sydney",
                "America/Argentina/Buenos_Aires",
                "Etc/GMT+10",
                "UTC",
            ] {
                assert!(is_name(name), "{name}");
            }
            for name in ["", "/etc/passwd", "../../etc/passwd", "a b", ":x"] {
                assert!(!is_name(name), "{name}");
            }
        }
    }
}

pub mod commands {
    use super::*;
    use crate::games::commands::{resolve_steam_id, GamesAccount};
    use crate::host::State;
    use crate::steam_agent::AgentManager;

    /// `None` from a Cloud that never got one, see [`RECEIVED`].
    #[cfg_attr(feature = "desktop", tauri::command)]
    pub async fn export_setup(
        app_handle: AppHandle,
        agent_manager: State<'_, AgentManager>,
        account: GamesAccount,
    ) -> AppResult<Option<Setup>> {
        let steam_id = resolve_steam_id(&account, &agent_manager).await?;
        let dir = account_dir(&app_handle, &steam_id)?;
        if cfg!(not(feature = "desktop")) && !dir.join(RECEIVED).exists() {
            return Ok(None);
        }
        let mut setup = collect(&dir)?;
        setup.mark = if cfg!(feature = "desktop") {
            Some(format!("{:016x}", rand::random::<u64>()))
        } else {
            mark(&dir)
        };
        Ok(Some(setup))
    }

    /// Of the last package this side got, see [`Setup::mark`].
    #[cfg_attr(feature = "desktop", tauri::command)]
    pub async fn get_setup_mark(
        app_handle: AppHandle,
        agent_manager: State<'_, AgentManager>,
        account: GamesAccount,
    ) -> AppResult<Option<String>> {
        let steam_id = resolve_steam_id(&account, &agent_manager).await?;
        Ok(mark(&account_dir(&app_handle, &steam_id)?))
    }

    /// Replaces the account's lists and settings. Nothing may be running for it.
    #[cfg_attr(feature = "desktop", tauri::command)]
    pub async fn import_setup(
        app_handle: AppHandle,
        agent_manager: State<'_, AgentManager>,
        account: GamesAccount,
        setup: Setup,
        time_zone: Option<String>,
    ) -> AppResult<()> {
        let steam_id = resolve_steam_id(&account, &agent_manager).await?;
        put(&account_dir(&app_handle, &steam_id)?, &setup)
            .inspect_err(|e| tracing::warn!(steam_id, error = %e, "setup: couldn't be replaced"))?;
        #[cfg(not(feature = "desktop"))]
        if let Some(name) = time_zone {
            // Without it only a schedule is off, which is no reason to stop here
            if let Err(e) = super::time_zone::set(&app_handle, &name) {
                tracing::warn!(steam_id, error = %e, "setup: couldn't use the time zone");
            }
        }
        #[cfg(feature = "desktop")]
        drop(time_zone);
        let (files, orders) = (setup.files.len(), setup.orders.len());
        tracing::info!(
            steam_id,
            files,
            orders,
            "setup: lists and settings replaced"
        );
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("sgi-setup-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn package(files: Value, orders: Value) -> Setup {
        serde_json::from_value(json!({ "files": files, "orders": orders })).unwrap()
    }

    #[test]
    fn arrives_the_way_it_left() {
        let (from, to) = (folder("from"), folder("to"));
        let queue =
            json!({ "queue": [{ "appId": 480, "name": "Spacewar", "fromNewerVersion": 1 }] });
        fs::write(
            from.join("achievement_unlocker_queue.json"),
            queue.to_string(),
        )
        .unwrap();
        fs::create_dir_all(from.join(ORDER_DIR)).unwrap();
        fs::write(
            from.join(ORDER_DIR).join("480.json"),
            r#"{"achievements":[]}"#,
        )
        .unwrap();
        // Neither of these is a setting
        fs::write(from.join("games.json"), "{}").unwrap();
        fs::write(from.join(ORDER_DIR).join("notes.json"), "{}").unwrap();

        // What's there and isn't in the package goes
        fs::write(to.join("auto_idle.json"), r#"{"games":[]}"#).unwrap();
        fs::write(to.join("games.json"), "{}").unwrap();
        fs::create_dir_all(to.join(ORDER_DIR)).unwrap();
        fs::write(to.join(ORDER_DIR).join("10.json"), "{}").unwrap();

        let sent = serde_json::to_string(&collect(&from).unwrap()).unwrap();
        put(&to, &serde_json::from_str(&sent).unwrap()).unwrap();
        let arrived = collect(&to).unwrap();
        assert_eq!(arrived, collect(&from).unwrap());
        assert_eq!(arrived.files["achievement_unlocker_queue"], queue);
        assert_eq!(arrived.orders.keys().collect::<Vec<_>>(), [&480]);
        assert!(!to.join("auto_idle.json").exists());
        assert!(to.join("games.json").exists() && to.join(RECEIVED).exists());
    }

    #[test]
    fn writes_nothing_it_doesnt_know() {
        let dir = folder("unknown");
        let setup = package(
            json!({ "../../outside": {}, "games": {}, "auto_idle": { "games": [] } }),
            json!({}),
        );
        put(&dir, &setup).unwrap();
        assert!(dir.join("auto_idle.json").exists());
        assert!(!dir.join("games.json").exists());
        assert!(!dir.join("../../outside.json").exists());
        assert!(put(&dir, &package(json!({ "auto_idle": "text" }), json!({}))).is_err());
        // Refused as a whole, so the good one is still there
        assert!(dir.join("auto_idle.json").exists());
    }
}
