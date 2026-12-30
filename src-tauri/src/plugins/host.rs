//! Keeps track of the installed plugins, and runs them: once per signed-in account, or once for the
//! app, as each one's manifest says.

use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use futures::future::BoxFuture;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};

use super::api::{self, add_message, lock, Account, Instance, UiState, PLUGIN_EVENT};
use super::manifest::{Manifest, ProTier, Scope};
use super::messages::{Layout, Types};
use super::package::Package;
use super::permissions::{Grants, Permission, RiskLevel};
use super::revoked::{self, Revoked};
use super::runtime::{Code, Host, Runtime};
use super::{PluginError, PluginResult};
use crate::fs_utils::atomic_write_json;
use crate::platform;
use crate::steam_agent::ipc::RawSteamRequest;
use crate::steam_agent::AgentManager;

const RECORDS_FILE: &str = "installed.json";
const LANGUAGE_FILE: &str = "language.txt";
/// The app's own default, until its page has said otherwise.
const DEFAULT_LANGUAGE: &str = "en-US";
/// How long a plugin that listens for `stopping` gets to finish up. The user is waiting while SGI closes, though not looking
/// at anything.
const GOODBYE: Duration = Duration::from_secs(3);

/// What's remembered about an installed plugin. Everything else is read from its own file.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Record {
    enabled: bool,
    /// What the user accepted, which may be less than a newer version asks for.
    grants: Grants,
    /// The folder it's loaded from while it's being developed - see [`super::folder`].
    #[serde(default, skip_serializing_if = "Option::is_none")]
    folder: Option<PathBuf>,
}

struct Installed {
    package: Arc<Package>,
    record: Record,
    /// Different each time it's installed, so an open page knows to start over.
    revision: u64,
    /// Why the last change in its folder couldn't be loaded.
    folder_problem: Option<String>,
}

impl Installed {
    fn new(package: Package, record: Record) -> Self {
        static NEXT: AtomicU64 = AtomicU64::new(0);
        Self {
            package: Arc::new(package),
            record,
            revision: NEXT.fetch_add(1, Ordering::Relaxed),
            folder_problem: None,
        }
    }
}

struct Running {
    instance: Arc<Instance>,
    /// `None` for a plugin that's only pages.
    runtime: Option<Runtime>,
    /// Why the background script ended by itself, if it did.
    problem: Arc<Mutex<Option<String>>>,
}

/// A plugin and the account it's running for, by the account's `AgentManager` key.
type RunKey = (String, Option<String>);

#[derive(Default)]
pub struct PluginHost {
    installed: Mutex<BTreeMap<String, Installed>>,
    /// Ones whose file couldn't be opened this time, such as a plugin made for a newer version of the
    /// app. Remembered, so they're back once it can be.
    unopened: Mutex<BTreeMap<String, Record>>,
    running: Mutex<HashMap<RunKey, Running>>,
    /// Stopped, but still finishing up - see [`PluginHost::say_goodbye`].
    finishing: Mutex<Vec<(RunKey, Arc<Runtime>)>>,
    /// Signed-in accounts by key.
    accounts: Mutex<HashMap<String, Account>>,
    /// The ones Steam dropped, until it's back.
    dropped: Mutex<HashSet<String>>,
    revoked: Mutex<Vec<Revoked>>,
    /// The user's PRO plan, as last confirmed by the app's page - see [`PluginHost::set_tier`].
    tier: Mutex<Option<ProTier>>,
    /// The app's language, once known - see [`PluginHost::set_language`].
    language: Mutex<Option<String>>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RequestedPermission {
    permission: Permission,
    risk: RiskLevel,
    /// Not accepted before: for an update, the part to ask about.
    new: bool,
}

/// What the install prompt shows.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Inspection {
    manifest: Manifest,
    icon_url: String,
    signed: bool,
    installed_version: Option<String>,
    permissions: Vec<RequestedPermission>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginInfo {
    manifest: Manifest,
    /// The icon's picture as a `data:` address, so showing it needs no request to the plugin's own.
    icon_url: String,
    signed: bool,
    enabled: bool,
    folder: Option<PathBuf>,
    folder_problem: Option<String>,
    revision: u64,
    /// Set when the project owner has turned it off for everyone. It can only be removed or updated.
    revoked: Option<Revoked>,
    permissions: Vec<RequestedPermission>,
    /// One per account it's running for. `account` is null for an app-wide plugin.
    instances: Vec<InstanceInfo>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstanceInfo {
    account: Option<String>,
    problem: Option<String>,
    #[serde(flatten)]
    ui: UiState,
}

impl PluginHost {
    /// Reads what's installed. A plugin that no longer opens (a damaged file, or an unsigned one in a
    /// release build) is left out, but its file stays for the user to deal with.
    pub fn load(app: &AppHandle) {
        let host = app.state::<PluginHost>();
        if let Ok(dir) = plugins_dir(app) {
            *lock(&host.revoked) = revoked::read_saved(&dir);
            *lock(&host.language) = std::fs::read_to_string(dir.join(LANGUAGE_FILE)).ok();
        }
        let records: BTreeMap<String, Record> = read_records(app).unwrap_or_else(|e| {
            tracing::warn!(error = %e, "plugins: failed to read the installed list");
            BTreeMap::new()
        });
        for (id, record) in records {
            let opened = package_path(app, &id)
                .and_then(|path| std::fs::read(path).map_err(storage_failed))
                .and_then(|bytes| Package::open(&bytes));
            match opened {
                Ok(package) if package.manifest.id == id => {
                    tracing::info!(plugin = %id, version = %package.manifest.version, enabled = record.enabled, "plugins: loaded");
                    lock(&host.installed).insert(id, Installed::new(package, record));
                }
                Ok(_) => tracing::warn!(plugin = %id, "plugins: the file holds a different plugin"),
                Err(e) => {
                    tracing::warn!(plugin = %id, error = %e, "plugins: couldn't be loaded");
                    lock(&host.unopened).insert(id, record);
                }
            }
        }
        host.start_missing(app);

        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            loop {
                // Someone without plugins has nothing to turn off.
                if !lock(&app.state::<PluginHost>().installed).is_empty() {
                    Self::refresh_revoked(&app).await;
                }
                tokio::time::sleep(revoked::CHECK_EVERY).await;
            }
        });
    }

    /// Reads the list of plugins turned off for everyone, and stops or restarts what it changes. A
    /// failure is only logged: the list from last time still applies.
    pub async fn refresh_revoked(app: &AppHandle) {
        let list = match revoked::fetch().await {
            Ok(list) => list,
            Err(e) => {
                tracing::warn!(error = %e, "plugins: failed to read the revoked list");
                return;
            }
        };
        let host = app.state::<PluginHost>();
        if *lock(&host.revoked) == list {
            return;
        }
        if let Ok(dir) = plugins_dir(app) {
            revoked::save(&dir, &list);
        }
        // Set before stopping anything, so nothing can start in between (see `start_missing`).
        *lock(&host.revoked) = list;
        let stop: Vec<String> = lock(&host.installed)
            .iter()
            .filter(|(id, plugin)| host.revoked(id, &plugin.package.manifest.version).is_some())
            .map(|(id, _)| id.clone())
            .collect();
        for id in &stop {
            tracing::warn!(plugin = %id, "plugins: turned off for everyone");
        }
        host.stop_where(|(running, _)| stop.contains(running));
        host.start_missing(app);
    }

    pub fn revoked(&self, id: &str, version: &str) -> Option<Revoked> {
        lock(&self.revoked)
            .iter()
            .find(|revoked| revoked.covers(id, version))
            .cloned()
    }

    /// The app's page owns the language, and says so when it starts and whenever it changes. Kept in a
    /// file as well, because a plugin's background script can start before the page has.
    pub fn set_language(&self, app: &AppHandle, language: &str) {
        let previous = lock(&self.language).replace(language.to_string());
        if previous.as_deref() == Some(language) {
            return;
        }
        let saved = plugins_dir(app).and_then(|dir| {
            std::fs::create_dir_all(&dir)
                .and_then(|()| std::fs::write(dir.join(LANGUAGE_FILE), language))
                .map_err(storage_failed)
        });
        if let Err(e) = saved {
            tracing::warn!(error = %e, "plugins: failed to save the language");
        }
        for running in lock(&self.running).values() {
            if let Some(runtime) = &running.runtime {
                runtime.event("language-changed", json!(language));
            }
        }
    }

    /// The app's page checks the subscription, and says what it found when it starts and whenever that
    /// changes. Until then only plugins for everyone run. Losing a plan stops its plugins straight
    /// away, but they stay installed with everything they saved, and carry on once it's back.
    ///
    /// LICENSE NOTICE (Elastic License 2.0): together with [`Manifest::is_included_in`] this is part of
    /// the license key functionality, which the license forbids changing, disabling or circumventing.
    pub fn set_tier(&self, app: &AppHandle, tier: Option<ProTier>) {
        if std::mem::replace(&mut *lock(&self.tier), tier) == tier {
            return;
        }
        let excluded: Vec<String> = lock(&self.installed)
            .iter()
            .filter(|(_, plugin)| !plugin.package.manifest.is_included_in(tier))
            .map(|(id, _)| id.clone())
            .collect();
        tracing::info!(?tier, ?excluded, "plugins: PRO plan changed");
        self.stop_where(|(running, _)| excluded.contains(running));
        self.start_missing(app);
    }

    pub fn tier(&self) -> Option<ProTier> {
        *lock(&self.tier)
    }

    pub fn language(&self) -> String {
        lock(&self.language)
            .clone()
            .unwrap_or_else(|| DEFAULT_LANGUAGE.to_string())
    }

    pub fn account_online(&self, app: &AppHandle, username: &str, steam_id: &str) {
        let account = Account {
            username: username.to_string(),
            steam_id: steam_id.to_string(),
        };
        let known = lock(&self.accounts).insert(username.to_string(), account.clone());
        if known.is_some_and(|known| known != account) {
            self.stop_where(|(_, running_for)| running_for.as_deref() == Some(username));
        }
        self.start_missing(app);
        let was_dropped = lock(&self.dropped).remove(username);

        // SteamUtility starts out listening to nothing, and this may be a new process for an account
        // whose plugins were running all along.
        let (app, username) = (app.clone(), username.to_string());
        tauri::async_runtime::spawn(async move {
            if let Err(e) = Self::update_listening(&app, &username).await {
                tracing::warn!(account = %username, error = %e, "plugins: failed to set what to hear from Steam");
            }
            // Last, so nothing is missed between a plugin catching up and hearing from Steam again. It
            // may have dropped once more by now.
            let host = app.state::<PluginHost>();
            if was_dropped && !lock(&host.dropped).contains(&username) {
                for instance in host.instances_for(&username) {
                    instance.tell("steam-connected", Value::Null);
                }
            }
        });
    }

    /// Steam dropped the account's connection and SteamUtility is getting it back, which it can try
    /// many times. Its plugins keep running.
    pub fn account_dropped(&self, username: &str) {
        if lock(&self.accounts).contains_key(username)
            && lock(&self.dropped).insert(username.to_string())
        {
            for instance in self.instances_for(username) {
                instance.tell("steam-disconnected", Value::Null);
            }
        }
    }

    /// The account's own plugins. App-wide ones aren't any account's.
    pub fn instances_for(&self, username: &str) -> Vec<Arc<Instance>> {
        lock(&self.running)
            .iter()
            .filter(|((_, account), _)| account.as_deref() == Some(username))
            .map(|(_, running)| running.instance.clone())
            .collect()
    }

    pub fn username_of(&self, steam_id: &str) -> Option<String> {
        lock(&self.accounts)
            .values()
            .find(|account| account.steam_id == steam_id)
            .map(|account| account.username.clone())
    }

    pub fn account_offline(&self, username: &str) {
        lock(&self.dropped).remove(username);
        lock(&self.accounts).remove(username);
        let stopped = self.take_where(|(_, account)| account.as_deref() == Some(username));
        for (key, mut running) in stopped {
            if let Some(runtime) = running.runtime.take() {
                self.say_goodbye(key.clone(), &running.instance, runtime);
            }
            let_go(key, running);
        }
    }

    /// A script that asked for it hears that its account has signed out, and can still send a last message or save
    /// something before it's stopped. Steam itself is out of reach by then.
    fn say_goodbye(&self, key: RunKey, instance: &Arc<Instance>, runtime: Runtime) {
        if !instance.goodbye.wanted.load(Ordering::Relaxed) {
            return;
        }
        let (instance, runtime) = (instance.clone(), Arc::new(runtime));
        lock(&self.finishing).push((key, runtime.clone()));
        runtime.event("stopping", json!({ "reason": "signed-out" }));
        tauri::async_runtime::spawn(async move {
            let _ = tokio::time::timeout(GOODBYE, instance.goodbye.said.notified()).await;
            lock(&instance.host().finishing).retain(|(_, other)| !Arc::ptr_eq(other, &runtime));
        });
    }

    /// The same for all of them, when the app closes. Returns as soon as they're done, and right away if none asked.
    pub async fn closing(&self, app: &AppHandle) {
        let waiting: Vec<Arc<Instance>> = lock(&self.running)
            .values()
            .filter(|running| running.instance.goodbye.wanted.load(Ordering::Relaxed))
            .filter_map(|running| {
                let runtime = running.runtime.as_ref()?;
                runtime.event("stopping", json!({ "reason": "closing" }));
                Some(running.instance.clone())
            })
            .collect();
        if waiting.is_empty() {
            return;
        }
        // They no longer answer, so they'd look like they've crashed.
        for window in app.webview_windows().values() {
            let _ = window.hide();
        }
        let all = futures::future::join_all(
            waiting
                .iter()
                .map(|instance| instance.goodbye.said.notified()),
        );
        if tokio::time::timeout(GOODBYE, all).await.is_err() {
            tracing::warn!("plugins: closing without waiting any longer for one to finish up");
        }
    }

    /// Hands a message from Steam to the account's plugins that asked for it.
    pub fn steam_event(&self, username: &str, name: &str, mut payload: Value) {
        let (event, field) = match name {
            "steam_notification" => ("steam-notification", "method"),
            "steam_gc_message" => ("steam-game-message", "appId"),
            _ => ("steam-message", "msgType"),
        };
        let subject = &payload[field];
        let number = subject
            .as_u64()
            .and_then(|number| u32::try_from(number).ok());
        let subject = subject.clone();
        let layout = match (event, subject.as_str(), number) {
            // A notification carries what its method takes.
            ("steam-notification", Some(method), _) => Layout::of_request(method),
            ("steam-message", _, Some(msg_type)) => Layout::of_message(msg_type),
            _ => None,
        };
        add_message(&mut payload, layout, &Types::new());
        for (_, running) in lock(&self.running)
            .iter()
            .filter(|((_, account), _)| account.as_deref() == Some(username))
        {
            let listening = lock(&running.instance.listening);
            let wanted = match event {
                "steam-notification" => subject.as_str().is_some_and(|method| {
                    listening
                        .notifications
                        .iter()
                        .any(|wanted| wanted.eq_ignore_ascii_case(method))
                }),
                "steam-game-message" => number.is_some_and(|app| listening.games.contains(&app)),
                _ => number.is_some_and(|message| listening.messages.contains(&message)),
            };
            if let (true, Some(runtime)) = (wanted, &running.runtime) {
                runtime.event(event, payload.clone());
            }
        }
    }

    pub fn plugin_event(&self, id: &str, account: Option<&str>, event: &str, data: Value) {
        let key = (id.to_string(), account.map(AgentManager::key_for));
        if let Some(runtime) = lock(&self.running)
            .get(&key)
            .and_then(|running| running.runtime.as_ref())
        {
            runtime.event(event, data);
        }
    }

    /// Tells SteamUtility everything the account's plugins want to hear between them. It keeps one
    /// list per account and each update replaces it.
    pub async fn update_listening(app: &AppHandle, username: &str) -> PluginResult<()> {
        let mut raw = RawSteamRequest {
            msg_types: Some(Vec::new()),
            methods: Some(Vec::new()),
            ..Default::default()
        };
        let mut games = Vec::new();
        for (_, running) in lock(&app.state::<PluginHost>().running)
            .iter()
            .filter(|((_, account), _)| account.as_deref() == Some(username))
        {
            let listening = lock(&running.instance.listening);
            raw.msg_types
                .get_or_insert_default()
                .extend(&listening.messages);
            raw.methods
                .get_or_insert_default()
                .extend(listening.notifications.iter().cloned());
            games.extend(&listening.games);
        }
        app.state::<AgentManager>()
            .raw_steam(
                username,
                "steam_subscribe",
                None,
                Some(games),
                raw,
                std::time::Duration::from_secs(5),
            )
            .await
            .map(|_| ())
            .map_err(|e| PluginError::Steam(e.code()))
    }

    pub fn list(&self) -> Vec<PluginInfo> {
        let running = lock(&self.running);
        lock(&self.installed)
            .iter()
            .map(|(id, plugin)| PluginInfo {
                manifest: plugin.package.manifest.clone(),
                icon_url: plugin.package.icon_url(),
                signed: plugin.package.signed,
                enabled: plugin.record.enabled,
                folder: plugin.record.folder.clone(),
                folder_problem: plugin.folder_problem.clone(),
                revision: plugin.revision,
                revoked: self.revoked(id, &plugin.package.manifest.version),
                permissions: requested(&plugin.package.manifest, &plugin.record.grants),
                instances: running
                    .iter()
                    .filter(|((running_id, _), _)| running_id == id)
                    .map(|((_, account), running)| InstanceInfo {
                        account: account.clone(),
                        problem: lock(&running.problem).clone(),
                        ui: lock(&running.instance.ui).clone(),
                    })
                    .collect(),
            })
            .collect()
    }

    pub fn inspect(&self, bytes: &[u8]) -> PluginResult<Inspection> {
        let package = Package::open(bytes)?;
        let installed = lock(&self.installed);
        let current = installed.get(&package.manifest.id);
        let grants = current
            .map(|current| current.record.grants.clone())
            .unwrap_or_default();
        Ok(Inspection {
            permissions: requested(&package.manifest, &grants),
            installed_version: current.map(|current| current.package.manifest.version.clone()),
            signed: package.signed,
            icon_url: package.icon_url(),
            manifest: package.manifest,
        })
    }

    /// `accepted` is what the user was shown. It has to cover what the plugin asks for, in case the
    /// file changed after they looked at it.
    pub fn install(
        &self,
        app: &AppHandle,
        bytes: &[u8],
        accepted: Vec<Permission>,
        folder: Option<PathBuf>,
    ) -> PluginResult<()> {
        let package = Package::open(bytes)?;
        let id = package.manifest.id.clone();
        if let Some(missing) = Grants::new(accepted)
            .missing(&package.manifest.permissions)
            .first()
        {
            return Err(PluginError::PermissionDenied(missing.to_string()));
        }
        if self.revoked(&id, &package.manifest.version).is_some() {
            return Err(PluginError::Revoked);
        }
        if !package.manifest.is_included_in(*lock(&self.tier)) {
            return Err(PluginError::NeedsPro);
        }

        let path = package_path(app, &id)?;
        let staged = path.with_extension("new");
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(storage_failed)?;
        }
        std::fs::write(&staged, bytes).map_err(storage_failed)?;
        std::fs::rename(&staged, &path).map_err(storage_failed)?;

        self.stop_where(|(running, _)| *running == id);
        let version = package.manifest.version.clone();
        let record = Record {
            enabled: true,
            grants: Grants::new(package.manifest.permissions.clone()),
            folder,
        };
        lock(&self.unopened).remove(&id);
        lock(&self.installed).insert(id.clone(), Installed::new(package, record));
        self.save_records(app)?;
        tracing::info!(plugin = %id, %version, "plugins: installed");
        self.start_missing(app);
        changed(app);
        Ok(())
    }

    /// Plugins being developed, with their folders. Ones that are turned off are left alone.
    pub fn folders(&self) -> Vec<(String, PathBuf)> {
        lock(&self.installed)
            .iter()
            .filter(|(_, plugin)| plugin.record.enabled)
            .filter_map(|(id, plugin)| Some((id.clone(), plugin.record.folder.clone()?)))
            .collect()
    }

    /// Whether exactly this file is what's installed, and working.
    pub fn is_installed(&self, app: &AppHandle, id: &str, bytes: &[u8]) -> bool {
        lock(&self.installed)
            .get(id)
            .is_some_and(|plugin| plugin.folder_problem.is_none())
            && package_path(app, id)
                .and_then(|path| std::fs::read(path).map_err(storage_failed))
                .is_ok_and(|installed| installed == bytes)
    }

    pub fn folder_failed(&self, app: &AppHandle, id: &str, problem: String) {
        if let Some(plugin) = lock(&self.installed).get_mut(id) {
            plugin.folder_problem = Some(problem);
        }
        changed(app);
    }

    /// `keep_data` leaves its saved data and settings for if it's installed again.
    pub fn remove(&self, app: &AppHandle, id: &str, keep_data: bool) -> PluginResult<()> {
        // Looked up first: `id` comes from the page, and becomes part of a path below.
        if lock(&self.installed).remove(id).is_none() {
            return Err(PluginError::InvalidArgument(
                "it isn't installed".to_string(),
            ));
        }
        self.stop_where(|(running, _)| running == id);
        self.save_records(app)?;
        let removed = std::fs::remove_file(package_path(app, id)?);
        if let Err(e) = removed.or_else(ignore_missing) {
            tracing::warn!(plugin = %id, error = %e, "plugins: failed to delete the file");
        }
        if !keep_data {
            api::delete_secrets(&data_dir(app, id)?);
            let removed = std::fs::remove_dir_all(data_dir(app, id)?);
            if let Err(e) = removed.or_else(ignore_missing) {
                tracing::warn!(plugin = %id, error = %e, "plugins: failed to delete saved data");
            }
        }
        tracing::info!(plugin = %id, keep_data, "plugins: removed");
        changed(app);
        Ok(())
    }

    pub fn set_enabled(&self, app: &AppHandle, id: &str, enabled: bool) -> PluginResult<()> {
        lock(&self.installed)
            .get_mut(id)
            .ok_or_else(|| PluginError::InvalidArgument("it isn't installed".to_string()))?
            .record
            .enabled = enabled;
        self.save_records(app)?;
        tracing::info!(plugin = %id, enabled, "plugins: turned on or off");
        if enabled {
            self.start_missing(app);
        } else {
            self.stop_where(|(running, _)| running == id);
        }
        changed(app);
        Ok(())
    }

    pub fn instance(&self, id: &str, account: Option<&str>) -> PluginResult<Arc<Instance>> {
        let running = lock(&self.running);
        [account.map(AgentManager::key_for), None]
            .into_iter()
            .find_map(|account| running.get(&(id.to_string(), account)))
            .map(|running| running.instance.clone())
            .ok_or(PluginError::NotRunning)
    }

    /// Asks a plugin's background script something for one of its pages.
    pub async fn ask(
        &self,
        id: &str,
        account: Option<&str>,
        name: String,
        data: Value,
    ) -> PluginResult<Result<Value, String>> {
        let answer = {
            let running = lock(&self.running);
            [account.map(AgentManager::key_for), None]
                .into_iter()
                .find_map(|account| running.get(&(id.to_string(), account)))
                .and_then(|running| running.runtime.as_ref())
                .map(|runtime| runtime.ask(name, data))
                .ok_or(PluginError::NotRunning)?
        };
        Ok(answer.await)
    }

    pub fn package(&self, id: &str) -> Option<(Arc<Package>, Grants)> {
        lock(&self.installed)
            .get(id)
            .map(|plugin| (plugin.package.clone(), plugin.record.grants.clone()))
    }

    /// Starts everything that should be running and isn't.
    fn start_missing(&self, app: &AppHandle) {
        let accounts: Vec<Account> = lock(&self.accounts).values().cloned().collect();
        let mut wanted = Vec::new();
        for plugin in lock(&self.installed).values() {
            if !plugin.record.enabled {
                continue;
            }
            let runs_for = match plugin.package.manifest.scope {
                Scope::App => vec![None],
                Scope::Account => accounts.iter().cloned().map(Some).collect(),
            };
            for account in runs_for {
                wanted.push((
                    plugin.package.clone(),
                    plugin.record.grants.clone(),
                    account,
                ));
            }
        }

        let mut running = lock(&self.running);
        for (package, grants, account) in wanted {
            let id = package.manifest.id.clone();
            let key = (
                id.clone(),
                account.as_ref().map(|account| account.username.clone()),
            );
            // Checked while holding `running`, so one turned off just now is either skipped here or
            // stopped by `refresh_revoked` straight after. The same goes for `set_tier`.
            if running.contains_key(&key)
                || self.revoked(&id, &package.manifest.version).is_some()
                || !package.manifest.is_included_in(*lock(&self.tier))
            {
                continue;
            }
            // Signed in again already: two at once would undo each other's saved data.
            lock(&self.finishing).retain(|(finishing, _)| *finishing != key);
            match start(app, package, grants, account) {
                Ok(started) => {
                    tracing::info!(plugin = %id, account = ?key.1, "plugins: started");
                    running.insert(key, started);
                }
                Err(e) => tracing::warn!(plugin = %id, error = %e, "plugins: failed to start"),
            }
        }
        drop(running);
        changed(app);
    }

    /// Without a goodbye: this is for one that's turned off, removed, updated or found to be harmful.
    fn stop_where(&self, stop: impl Fn(&RunKey) -> bool) {
        for (key, running) in self.take_where(stop) {
            let_go(key, running);
        }
    }

    fn take_where(&self, stop: impl Fn(&RunKey) -> bool) -> Vec<(RunKey, Running)> {
        lock(&self.finishing).retain(|(key, _)| !stop(key));
        lock(&self.running).extract_if(|key, _| stop(key)).collect()
    }

    fn save_records(&self, app: &AppHandle) -> PluginResult<()> {
        let mut records = lock(&self.unopened).clone();
        records.extend(
            lock(&self.installed)
                .iter()
                .map(|(id, plugin)| (id.clone(), plugin.record.clone())),
        );
        let path = plugins_dir(app)?.join(RECORDS_FILE);
        atomic_write_json(&path, &records).map_err(storage_failed)
    }
}

/// Stops it, if it still runs, and the games it has idling.
fn let_go((id, account): RunKey, running: Running) {
    let Running {
        instance, runtime, ..
    } = running;
    drop(runtime);
    tracing::info!(plugin = %id, ?account, "plugins: stopped");
    // Its games would otherwise idle on with nothing in charge of them.
    tauri::async_runtime::spawn(async move {
        if instance.account.is_some() {
            // Fails when the account has gone, which has dropped its games already.
            if let Err(e) = instance.claim_games(Vec::new()).await {
                tracing::debug!(plugin = %id, error = %e, "plugins: no games to let go of");
            }
        }
    });
}

fn start(
    app: &AppHandle,
    package: Arc<Package>,
    grants: Grants,
    account: Option<Account>,
) -> PluginResult<Running> {
    let id = package.manifest.id.clone();
    let instance = Arc::new(Instance::new(
        app.clone(),
        package.clone(),
        account,
        grants,
        &data_dir(app, &id)?,
    ));
    let problem = Arc::new(Mutex::new(None));
    let runtime = match &package.manifest.background {
        None => None,
        Some(file) => {
            let files = package.clone();
            let code = Code {
                main: file.clone(),
                read: Arc::new(move |name| String::from_utf8(files.file(name)?.to_vec()).ok()),
            };
            let host = Arc::new(InstanceHost {
                app: app.clone(),
                instance: instance.clone(),
                problem: problem.clone(),
            });
            Some(
                Runtime::start(
                    &id,
                    code,
                    info(app, &instance),
                    host,
                    tauri::async_runtime::handle().inner().clone(),
                )
                .map_err(storage_failed)?,
            )
        }
    };
    Ok(Running {
        instance,
        runtime,
        problem,
    })
}

/// The fixed part of a plugin's `sgi` object.
pub fn info(app: &AppHandle, instance: &Instance) -> Value {
    let manifest = &instance.package.manifest;
    json!({
        "id": manifest.id,
        "version": manifest.version,
        "appVersion": env!("CARGO_PKG_VERSION"),
        "platform": std::env::consts::OS,
        "language": app.state::<PluginHost>().language(),
        "account": instance
            .account
            .as_ref()
            .map(|account| json!({ "steamId": account.steam_id })),
    })
}

struct InstanceHost {
    app: AppHandle,
    instance: Arc<Instance>,
    problem: Arc<Mutex<Option<String>>>,
}

impl Host for InstanceHost {
    fn call(&self, method: String, params: Value) -> BoxFuture<'static, PluginResult<Value>> {
        let instance = self.instance.clone();
        Box::pin(async move { instance.call(&method, params).await })
    }

    fn log(&self, level: &str, message: &str) {
        let plugin = self.instance.id();
        // Kept short so a chatty plugin can't fill the user's log with its data.
        let message: String = message.chars().take(1000).collect();
        match level {
            "error" => tracing::error!(plugin, "plugin: {message}"),
            "warn" => tracing::warn!(plugin, "plugin: {message}"),
            "debug" => tracing::debug!(plugin, "plugin: {message}"),
            _ => tracing::info!(plugin, "plugin: {message}"),
        }
    }

    fn stopped(&self, reason: String) {
        tracing::error!(plugin = self.instance.id(), %reason, "plugins: the background script stopped");
        self.instance.discord.stop();
        *lock(&self.problem) = Some(reason);
        changed(&self.app);
    }
}

fn requested(manifest: &Manifest, grants: &Grants) -> Vec<RequestedPermission> {
    let mut permissions: Vec<RequestedPermission> = manifest
        .permissions
        .iter()
        .map(|permission| RequestedPermission {
            risk: permission.risk(),
            new: !grants.allows(permission),
            permission: permission.clone(),
        })
        .collect();
    // The worst first. The sort keeps the developer's own order within a level.
    permissions.sort_by_key(|permission| std::cmp::Reverse(permission.risk));
    permissions
}

/// The app's page re-reads the whole list, so it can't end up showing half of a change.
fn changed(app: &AppHandle) {
    let _ = app.emit(PLUGIN_EVENT, json!({ "kind": "changed" }));
}

fn read_records(app: &AppHandle) -> PluginResult<BTreeMap<String, Record>> {
    match std::fs::read(plugins_dir(app)?.join(RECORDS_FILE)) {
        Ok(json) => serde_json::from_slice(&json).map_err(|e| storage_failed(e.into())),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(BTreeMap::new()),
        Err(e) => Err(storage_failed(e)),
    }
}

fn plugins_dir(app: &AppHandle) -> PluginResult<PathBuf> {
    platform::plugins_dir(app).map_err(|e| PluginError::Storage(e.to_string()))
}

fn package_path(app: &AppHandle, id: &str) -> PluginResult<PathBuf> {
    Ok(plugins_dir(app)?.join(format!("{id}.sgi")))
}

fn data_dir(app: &AppHandle, id: &str) -> PluginResult<PathBuf> {
    Ok(plugins_dir(app)?.join("data").join(id))
}

fn ignore_missing(e: std::io::Error) -> std::io::Result<()> {
    if e.kind() == std::io::ErrorKind::NotFound {
        Ok(())
    } else {
        Err(e)
    }
}

fn storage_failed(e: std::io::Error) -> PluginError {
    PluginError::Storage(e.to_string())
}
