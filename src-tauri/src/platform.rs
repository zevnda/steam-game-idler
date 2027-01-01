//! Environment-detection helpers shared across features (portable-mode detection, cache/log
//! directory resolution) rather than owned by any single module.

use std::path::PathBuf;

use crate::error::{AppError, AppResult};
use crate::host::Manager;

/// Always `false` in debug builds; in release, `false` only when a `.installed` marker file sits
/// next to the executable (written by the NSIS installer, absent from the portable zip) - a
/// Windows-only concept. Linux has no "extract and run anywhere" equivalent: an AppImage's
/// squashfs mount is read-only at runtime, and deb/rpm install to `/usr/bin`, which a regular user
/// can't write to either. Every Linux release build uses `app_data_dir()` instead. macOS has no
/// portable mode either: writing next to the executable would mean writing inside the `.app`
/// bundle, which breaks its code signature, so it always uses `app_data_dir()` too.
#[cfg_attr(feature = "desktop", tauri::command)]
pub fn is_portable() -> bool {
    if cfg!(debug_assertions) {
        return false;
    }

    #[cfg(all(windows, feature = "desktop"))]
    {
        match tauri::utils::platform::current_exe() {
            Ok(mut exe_path) => {
                exe_path.pop();
                exe_path.push(".installed");
                !exe_path.exists()
            }
            Err(_) => true,
        }
    }

    #[cfg(not(all(windows, feature = "desktop")))]
    {
        false
    }
}

/// Whether this is a debug build - gates the SteamWarning modal so a dev machine without Steam
/// running doesn't get nagged. Compile-time constant, unlike `is_portable`'s runtime check.
#[cfg_attr(feature = "desktop", tauri::command)]
pub fn is_dev() -> bool {
    cfg!(debug_assertions)
}

/// Whether this build can self-update via the Tauri updater plugin - distinct from `is_portable()`
/// (which governs where data is stored, not whether an update can install). The two always agree
/// on Windows (a portable zip has no installer to invoke; an installed exe does), but diverge on
/// Linux: every packaging format uses `app_data_dir()`, yet only an AppImage can self-update,
/// since Tauri's Linux updater replaces the running AppImage file in place - not possible for a
/// deb/rpm install, whose binary lives in `/usr/bin`, owned by the system package manager.
/// Detected via the `APPIMAGE` env var, which every AppImage runtime sets unconditionally. On
/// macOS the `.app` self-updates unless it runs from somewhere its bundle can't be replaced (see
/// `macos_bundle_location`). Always `false` in debug builds first, same as `is_portable()` - a
/// `pnpm tauri dev` session must never walk into `performUpdate`'s downloadAndInstall/relaunch over itself. Checked
/// explicitly rather than delegated to `!is_portable()`/an `APPIMAGE` check, since both of those
/// resolve to values that would otherwise let a dev build through (`is_portable()` itself is
/// `false` in debug builds, and `APPIMAGE` may happen to be set on a dev machine).
#[cfg_attr(feature = "desktop", tauri::command)]
pub fn can_auto_update() -> bool {
    if cfg!(debug_assertions) {
        return false;
    }

    #[cfg(windows)]
    {
        !is_portable()
    }

    #[cfg(all(target_os = "macos", feature = "desktop"))]
    {
        macos_bundle_location() == MacosBundleLocation::Writable
    }

    #[cfg(not(any(windows, all(target_os = "macos", feature = "desktop"))))]
    {
        std::env::var_os("APPIMAGE").is_some()
    }
}

/// Tells the page which OS it's on, as `"windows"`/`"linux"`/`"macos"` (i.e. `std::env::consts::OS`
/// verbatim), before any of its own code runs. The frontend uses it to gate CLI-mode sign-in
/// (Windows-only; requires a real local Steam client), the 5 Game Coordinator titles (unsupported via
/// the daemon path everywhere, but only Windows has CLI mode as a fallback) and the macOS-native
/// window chrome.
///
/// Not a command the page has to ask: answers can take a while during startup. On macOS the Keychain
/// question after an update held them up until it was answered, and meanwhile the window had both the
/// native traffic lights and our own buttons.
pub fn os_script() -> String {
    format!("window.__SGI_OS__ = '{}'", std::env::consts::OS)
}

/// The oldest WebKitGTK that renders the app's ambient animations (the promo banner's shooting stars,
/// the GoPro button shimmer) smoothly. Measured on a VM: every jammy (22.04) WebKitGTK build tried
/// - 2.44.3 and 2.50.4 - lagged badly with them on, 2.52.x was smooth. 2.46-2.48 were never
/// measured, so this is the lowest *confirmed-good* version, not necessarily the true cutoff.
#[cfg(all(target_os = "linux", feature = "desktop"))]
const SMOOTH_ANIMATIONS_MIN_WEBKIT: (u32, u32) = (2, 52);

/// The (major, minor) version of the libwebkit2gtk actually loaded into this process - which,
/// for an AppImage, depends on whether `main.rs`'s `appimage_prefer_system_libraries` switched
/// to the host's copy or kept the bundled one, so it can't be known at build time.
#[cfg(all(target_os = "linux", feature = "desktop"))]
fn webkit_runtime_version() -> (u32, u32) {
    // SAFETY: plain getters returning constants baked into the loaded library - no
    // initialization, threading or pointer requirements.
    unsafe {
        (
            webkit2gtk::ffi::webkit_get_major_version(),
            webkit2gtk::ffi::webkit_get_minor_version(),
        )
    }
}

/// Whether the webview is too slow for the app's ambient animations, so the frontend should apply
/// `.force-reduced-motion` (see globals.css). Keyed on the running WebKitGTK version rather than
/// "is Linux", since the same Linux build is smooth on a current host WebKitGTK and laggy on an
/// old one (a jammy-era distro, or an AppImage falling back to its bundled copy). Always `false`
/// on Windows (WebView2) and macOS (WKWebView).
#[cfg_attr(feature = "desktop", tauri::command)]
pub fn needs_reduced_motion() -> bool {
    #[cfg(all(target_os = "linux", feature = "desktop"))]
    {
        webkit_runtime_version() < SMOOTH_ANIMATIONS_MIN_WEBKIT
    }

    #[cfg(not(all(target_os = "linux", feature = "desktop")))]
    {
        false
    }
}

/// Where the running macOS `.app` lives, as far as self-updating is concerned.
#[cfg(all(target_os = "macos", feature = "desktop"))]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum MacosBundleLocation {
    /// A normal install (e.g. `/Applications`) - Tauri's updater can swap the bundle in place.
    Writable,
    /// Run straight from the mounted DMG, which is read-only.
    DiskImage,
    /// Gatekeeper's App Translocation: an app opened without first being moved out of the folder
    /// it was downloaded to runs from a randomized read-only copy, so the bundle can't be replaced.
    Translocated,
    /// The executable path couldn't be resolved at all.
    Unknown,
}

#[cfg(all(target_os = "macos", feature = "desktop"))]
fn macos_bundle_location() -> MacosBundleLocation {
    let Ok(exe) = tauri::utils::platform::current_exe() else {
        return MacosBundleLocation::Unknown;
    };
    let exe = exe.to_string_lossy();
    if exe.contains("/AppTranslocation/") {
        MacosBundleLocation::Translocated
    } else if exe.starts_with("/Volumes/") {
        MacosBundleLocation::DiskImage
    } else {
        MacosBundleLocation::Writable
    }
}

/// Logs the runtime details a platform-specific report needs, once at startup. Linux: the CPU
/// architecture, and which WebKitGTK the app ended up on and why (the first thing to check for a
/// performance/rendering report). macOS: the OS version and where the bundle runs from, since a
/// copy run from the DMG or a translocated copy silently never updates. No-op on Windows.
pub fn log_runtime_environment() {
    #[cfg(all(target_os = "macos", feature = "desktop"))]
    {
        let location = macos_bundle_location();
        tracing::info!(
            os_version = %sysinfo::System::os_version().unwrap_or_else(|| "unknown".into()),
            bundle_location = ?location,
            can_auto_update = can_auto_update(),
            "platform: macos runtime"
        );
    }

    #[cfg(all(target_os = "linux", feature = "desktop"))]
    {
        let (major, minor) = webkit_runtime_version();
        // SGI_APPIMAGE_SYSTEM_LIBS / SGI_APPIMAGE_NVIDIA_BUNDLED are set by main.rs's
        // appimage_prefer_system_libraries, APPIMAGE by the AppImage runtime.
        let mode = if std::env::var_os("SGI_APPIMAGE_SYSTEM_LIBS").is_some() {
            "appimage, host libraries"
        } else if std::env::var_os("SGI_APPIMAGE_NVIDIA_BUNDLED").is_some() {
            "appimage, bundled libraries (nvidia driver detected)"
        } else if std::env::var_os("APPIMAGE").is_some() {
            "appimage, bundled libraries"
        } else {
            "system package"
        };
        // Linux ships both x86_64 and aarch64 builds, so record which one this report came from
        tracing::info!(
            arch = std::env::consts::ARCH,
            webkit = %format!("{major}.{minor}"),
            mode,
            reduced_motion = needs_reduced_motion(),
            "platform: linux webview runtime"
        );
    }
}

/// Portable-aware base directory every per-install file is rooted under: `<exe_dir>` in portable
/// mode, `<app_data_dir>` otherwise. Shared by `cache_dir`/`logs_dir` to avoid duplicating the branch.
#[cfg(feature = "desktop")]
fn base_dir(app_handle: &crate::host::AppHandle) -> AppResult<PathBuf> {
    if is_portable() {
        let mut exe_path = tauri::utils::platform::current_exe()
            .map_err(|e| AppError::PathResolution(e.to_string()))?;
        exe_path.pop();
        Ok(exe_path)
    } else {
        app_handle
            .path()
            .app_data_dir()
            .map_err(|e| AppError::PathResolution(e.to_string()))
    }
}

/// Without the app there's one folder for everything, chosen by whoever started it.
#[cfg(not(feature = "desktop"))]
fn base_dir(app_handle: &crate::host::AppHandle) -> AppResult<PathBuf> {
    Ok(app_handle.data_dir())
}

/// The base cache directory: `<exe_dir>/cache` in portable mode, `<app_data_dir>/cache` otherwise.
/// Also holds `settings.json` and per-account data, not just disposable cache -
/// `debug::commands::clear_all_cache_files` wiping it reflects that. Callers create the directory
/// themselves if they're about to write into it - this only resolves the path.
pub fn cache_dir(app_handle: &crate::host::AppHandle) -> AppResult<PathBuf> {
    base_dir(app_handle).map(|dir| dir.join("cache"))
}

/// Installed plugins and their data: `<exe_dir>/plugins` in portable mode, `<app_data_dir>/plugins`
/// otherwise. Beside `cache_dir`, so clearing the cache doesn't uninstall anything.
pub fn plugins_dir(app_handle: &crate::host::AppHandle) -> AppResult<PathBuf> {
    base_dir(app_handle).map(|dir| dir.join("plugins"))
}

/// What SGI did for each account (see `history`): `<exe_dir>/history` in portable mode,
/// `<app_data_dir>/history` otherwise. Beside `cache_dir`, so clearing the cache doesn't lose it.
pub fn history_dir(app_handle: &crate::host::AppHandle) -> AppResult<PathBuf> {
    base_dir(app_handle).map(|dir| dir.join("history"))
}

/// The log directory: `<exe_dir>/logs` in portable mode, `<app_data_dir>/logs` otherwise -
/// deliberately a sibling of `cache_dir`, not nested inside it, so cache clearing never races
/// the logger's permanently-open file handle.
pub fn logs_dir(app_handle: &crate::host::AppHandle) -> AppResult<PathBuf> {
    base_dir(app_handle).map(|dir| dir.join("logs"))
}
