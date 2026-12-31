//! Small windows of a plugin's own, opened by one of its pages (`sgi.windows.open`).
//!
//! Each shows a single page of the plugin under a slim bar the app draws. It loads the app's
//! `/plugin-window` route, which has none of the rest of the app in it: a second copy of the main
//! window would sign in and run everything twice. The page inside is the same sandboxed frame as in
//! the main window, so a window gives a plugin nothing but the space.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

use super::api::{lock, Instance};
use super::{PluginError, PluginResult};

/// Also what `capabilities/plugin-window.json` matches.
const LABEL: &str = "plugin-";
const MOST_PER_PLUGIN: usize = 10;
const MOST_TEXT: usize = 100;

#[derive(Default)]
pub struct PluginWindows {
    open: Mutex<HashMap<String, PluginWindow>>,
    next: AtomicU32,
}

/// What a window shows.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginWindow {
    plugin_id: String,
    account: Option<String>,
    /// The plugin's own name for it, so opening the same one again brings it to the front.
    id: String,
    page: String,
    title: String,
    /// Whatever the plugin wants its page to know, such as which chat to show.
    data: Value,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Wanted {
    id: String,
    #[serde(default)]
    page: Option<String>,
    #[serde(default)]
    title: Option<String>,
    #[serde(default)]
    data: Value,
    #[serde(default)]
    width: Option<f64>,
    #[serde(default)]
    height: Option<f64>,
}

pub fn open(app: &AppHandle, instance: &Instance, params: Value) -> PluginResult<()> {
    let wanted: Wanted =
        serde_json::from_value(params).map_err(|e| PluginError::InvalidArgument(e.to_string()))?;
    let window = describe(instance, &wanted)?;
    let windows = app.state::<PluginWindows>();

    let label = {
        let mut open = lock(&windows.open);
        let same = |other: &PluginWindow| {
            other.plugin_id == window.plugin_id
                && other.account == window.account
                && other.id == window.id
        };
        if let Some((label, _)) = open.iter().find(|(_, other)| same(other)) {
            if let Some(existing) = app.get_webview_window(label) {
                show(&existing);
                return Ok(());
            }
        }
        let theirs = |other: &&PluginWindow| other.plugin_id == window.plugin_id;
        if open.values().filter(theirs).count() >= MOST_PER_PLUGIN {
            return Err(PluginError::RequestFailed(
                "too many of this plugin's windows are open".to_string(),
            ));
        }
        let label = format!("{LABEL}{}", windows.next.fetch_add(1, Ordering::Relaxed));
        open.insert(label.clone(), window.clone());
        label
    };

    if let Err(e) = build(app, &label, &window, &wanted) {
        lock(&windows.open).remove(&label);
        tracing::warn!(plugin = %window.plugin_id, error = %e, "plugins: couldn't open a window");
        return Err(PluginError::RequestFailed(e.to_string()));
    }
    tracing::info!(plugin = %window.plugin_id, page = %window.page, "plugins: opened a window");
    Ok(())
}

fn describe(instance: &Instance, wanted: &Wanted) -> PluginResult<PluginWindow> {
    let bad = |what: &str| PluginError::InvalidArgument(what.to_string());
    let manifest = &instance.package.manifest;
    let short = |text: &str| text.chars().take(MOST_TEXT).collect::<String>();
    if wanted.id.is_empty() || wanted.id.chars().count() > MOST_TEXT {
        return Err(bad("id must be 1 to 100 characters"));
    }
    let page = match &wanted.page {
        Some(id) => manifest.pages.iter().find(|page| page.id == *id),
        None => manifest.pages.first(),
    }
    .ok_or_else(|| bad("page isn't one of the plugin's pages"))?;
    Ok(PluginWindow {
        plugin_id: manifest.id.clone(),
        account: instance
            .account
            .as_ref()
            .map(|account| account.username.clone()),
        id: wanted.id.clone(),
        page: page.id.clone(),
        title: short(
            &wanted
                .title
                .clone()
                .unwrap_or_else(|| instance.shown_name()),
        ),
        data: wanted.data.clone(),
    })
}

fn build(
    app: &AppHandle,
    label: &str,
    window: &PluginWindow,
    wanted: &Wanted,
) -> tauri::Result<()> {
    // Starts from the main window's settings: on Windows, every window sharing the app's browser
    // profile has to be created with the same browser options, or it isn't created at all.
    let mut config = app
        .config()
        .app
        .windows
        .first()
        .cloned()
        .expect("tauri.conf.json must define the main window");
    let size = |wanted: Option<f64>, usual: f64| {
        let wanted = wanted.filter(|size| size.is_finite()).unwrap_or(usual);
        wanted.clamp(280.0, 1600.0)
    };
    config.label = label.to_string();
    config.url = WebviewUrl::App("plugin-window".into());
    config.title = window.title.clone();
    config.width = size(wanted.width, 420.0);
    config.height = size(wanted.height, 600.0);
    config.min_width = Some(280.0);
    config.min_height = Some(280.0);
    config.focus = true;
    // Shown by the page once it has drawn (`plugin_window_ready`), so it doesn't flash empty. Linux
    // and macOS don't allow that, for the reasons given at `setup_window`.
    config.visible = !cfg!(windows);

    let builder = WebviewWindowBuilder::from_config(app, &config)?;
    // The ordinary title bar: the overlay one the main window has needs its buttons put back in place
    // all the time (`macos_titlebar.rs`), which isn't worth it here.
    #[cfg(target_os = "macos")]
    let builder = builder.decorations(true).transparent(false);
    let opened = builder
        .initialization_script(crate::platform::os_script())
        .initialization_script_for_all_frames(crate::FRAME_GUARD)
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .build()?;

    let app = app.clone();
    let label = label.to_string();
    opened.on_window_event(move |event| {
        if matches!(event, WindowEvent::Destroyed) {
            lock(&app.state::<PluginWindows>().open).remove(&label);
        }
    });
    Ok(())
}

fn show(window: &WebviewWindow) {
    let shown = window
        .unminimize()
        .and_then(|()| window.show())
        .and_then(|()| window.set_focus());
    if let Err(e) = shown {
        tracing::warn!(error = %e, "plugins: couldn't bring a window to the front");
    }
}

/// What the window asking should show.
#[tauri::command]
pub fn get_plugin_window(app_handle: AppHandle, window: WebviewWindow) -> Option<PluginWindow> {
    lock(&app_handle.state::<PluginWindows>().open)
        .get(window.label())
        .cloned()
}

#[tauri::command]
pub fn plugin_window_ready(window: WebviewWindow) {
    if window.label().starts_with(LABEL) {
        show(&window);
    }
}
