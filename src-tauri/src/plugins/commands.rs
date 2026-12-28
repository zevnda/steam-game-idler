//! What the app's own page can ask of the plugin system. Plugins can't call these themselves:
//! `plugin_call` and `plugin_ask` are made for them by the page that holds their frame, which is
//! also what decides the `plugin_id` and `account`.

use std::path::Path;

use serde_json::Value;
use tauri::{AppHandle, State};

use super::catalog::{Catalog, Listed};
use super::features::FeatureStarts;
use super::folder;
use super::host::{info, Inspection, PluginHost, PluginInfo};
use super::manifest::ProTier;
use super::permissions::Permission;
use super::windows;
use super::{PluginError, PluginResult};

#[tauri::command]
pub fn get_plugins(host: State<'_, PluginHost>) -> Vec<PluginInfo> {
    host.list()
}

/// The approved plugins. `refresh` asks for the list again even if it was read a moment ago.
#[tauri::command]
pub async fn get_plugin_list(
    catalog: State<'_, Catalog>,
    host: State<'_, PluginHost>,
    refresh: bool,
) -> PluginResult<Vec<Listed>> {
    let mut list = catalog
        .list(refresh)
        .await
        .inspect_err(|e| tracing::warn!(error = %e, "plugins: failed to read the approved list"))?;
    list.retain(|listed| host.revoked(&listed.id, &listed.version).is_none());
    Ok(list)
}

/// Downloads an approved plugin and returns its path, for `inspect_plugin` and `install_plugin`.
#[tauri::command]
pub async fn download_plugin(
    catalog: State<'_, Catalog>,
    plugin_id: String,
) -> PluginResult<std::path::PathBuf> {
    let result = catalog.fetch(&plugin_id).await;
    if let Err(e) = &result {
        tracing::warn!(plugin = %plugin_id, error = %e, "plugins: failed to download");
    }
    result
}

#[tauri::command]
pub async fn inspect_plugin(
    app_handle: AppHandle,
    host: State<'_, PluginHost>,
    path: String,
) -> PluginResult<Inspection> {
    host.inspect(&read_plugin(&app_handle, &path).await?)
}

#[tauri::command]
pub async fn install_plugin(
    app_handle: AppHandle,
    host: State<'_, PluginHost>,
    path: String,
    accepted: Vec<Permission>,
) -> PluginResult<()> {
    PluginHost::refresh_revoked(&app_handle).await;
    let bytes = read_plugin(&app_handle, &path).await?;
    let folder = Path::new(&path).is_dir().then(|| path.clone().into());
    let result = host.install(&app_handle, &bytes, accepted, folder);
    if let Err(e) = &result {
        tracing::warn!(error = %e, "plugins: failed to install");
    }
    result
}

#[tauri::command]
pub fn remove_plugin(
    app_handle: AppHandle,
    host: State<'_, PluginHost>,
    plugin_id: String,
    keep_data: bool,
) -> PluginResult<()> {
    host.remove(&app_handle, &plugin_id, keep_data)
}

#[tauri::command]
pub fn set_plugin_enabled(
    app_handle: AppHandle,
    host: State<'_, PluginHost>,
    plugin_id: String,
    enabled: bool,
) -> PluginResult<()> {
    host.set_enabled(&app_handle, &plugin_id, enabled)
}

/// The app's language, for plugins that have translations of their own.
#[tauri::command]
pub fn set_plugin_language(app_handle: AppHandle, host: State<'_, PluginHost>, language: String) {
    host.set_language(&app_handle, &language);
}

/// The user's PRO plan, for plugins that are part of one. Null for no plan.
#[tauri::command]
pub fn set_plugin_tier(app_handle: AppHandle, host: State<'_, PluginHost>, tier: Option<ProTier>) {
    host.set_tier(&app_handle, tier);
}

/// `info` is the app's own question, for what a new page starts with. Opening a window is only for
/// pages, so one always follows from something the user is looking at. Everything else is one of the
/// plugin's calls, the same as from its background script.
#[tauri::command]
pub async fn plugin_call(
    app_handle: AppHandle,
    host: State<'_, PluginHost>,
    plugin_id: String,
    account: Option<String>,
    method: String,
    params: Value,
) -> PluginResult<Value> {
    let instance = host.instance(&plugin_id, account.as_deref())?;
    if method == "info" {
        return Ok(info(&app_handle, &instance));
    }
    if method == "windows.open" {
        return windows::open(&app_handle, &instance, params).map(|()| Value::Null);
    }
    instance.call(&method, params).await
}

#[tauri::command]
pub async fn plugin_ask(
    host: State<'_, PluginHost>,
    plugin_id: String,
    account: Option<String>,
    name: String,
    data: Value,
) -> Result<Value, String> {
    host.ask(&plugin_id, account.as_deref(), name, data)
        .await
        .map_err(|e| e.to_string())?
}

/// The app's page answering a `startFeature` event. `problem` is a code, or null if it started.
#[tauri::command]
pub fn plugin_feature_answer(starts: State<'_, FeatureStarts>, id: u64, problem: Option<String>) {
    starts.answer(id, problem);
}

/// A `.sgi` file, or in development builds a plugin's folder.
async fn read_plugin(app: &AppHandle, path: &str) -> PluginResult<Vec<u8>> {
    if Path::new(path).is_dir() {
        return folder::pack(app, Path::new(path)).await;
    }
    std::fs::read(path).map_err(|e| PluginError::InvalidPackage(e.to_string()))
}
