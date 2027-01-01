//! Signing in to Steam Community through a hidden web view, the only way for Local Sign-in. See
//! [`super::session`], which decides when it's needed.

use std::path::PathBuf;
use std::time::Duration;

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow};

use super::SteamCookies;
use crate::error::{AppError, AppResult};
use crate::platform;

const SESSION_POLL_TIMEOUT: Duration = Duration::from_secs(300);
const SESSION_POLL_INTERVAL: Duration = Duration::from_millis(500);
const LOGIN_URL: &str = "https://steamcommunity.com/login/home/?goto=";

fn session_data_dir(app_handle: &AppHandle, steam_id: &str) -> AppResult<PathBuf> {
    Ok(platform::cache_dir(app_handle)?
        .join(steam_id)
        .join("card-farming-webview-data"))
}

/// Reads whatever `sessionid`/`steamLoginSecure`/`steamMachineAuth{steamId}` cookies currently sit
/// in this window's cookie jar - `None` unless both the required cookies (`sid`/`sls`) are present;
/// `sma` is genuinely optional (see `mod.rs`'s doc comment on [`SteamCookies`]).
fn extract_cookies(
    window: &WebviewWindow,
    label: &str,
    steam_id: &str,
) -> AppResult<Option<SteamCookies>> {
    let Some(webview) = window.get_webview(label) else {
        return Ok(None);
    };
    let cookies = webview
        .cookies_for_url(
            tauri::Url::parse("https://steamcommunity.com/").expect("static URL is always valid"),
        )
        .map_err(|e| AppError::SteamCommunitySessionFailed(e.to_string()))?;

    let sma_cookie_name = format!("steamMachineAuth{steam_id}");
    let mut sid = None;
    let mut sls = None;
    let mut sma = None;

    for cookie in cookies {
        match cookie.name() {
            "sessionid" => sid = Some(cookie.value().to_string()),
            "steamLoginSecure" => sls = Some(cookie.value().to_string()),
            name if name == sma_cookie_name => sma = Some(cookie.value().to_string()),
            _ => {}
        }
    }

    Ok(match (sid, sls) {
        (Some(sid), Some(sls)) => Some(SteamCookies { sid, sls, sma }),
        _ => None,
    })
}

/// Deletes this profile's `sessionid`/`steamLoginSecure`/`steamMachineAuth{steam_id}` cookies
/// before a forced silent-revalidate retry (see [`acquire`]'s `force_relogin` doc), so the
/// follow-up [`extract_cookies`] call can't just re-find the same values [`validate`] already
/// confirmed are dead - `extract_cookies` only ever checks presence, never server-side validity.
/// Reuses the exact `Cookie` objects WebView2 itself just reported holding (via `cookies_for_url`)
/// rather than reconstructing new ones with a guessed domain/path: `Webview::delete_cookie` matches
/// by the cookie's own attributes, and `ICoreWebView2CookieManager` needs those to agree with what
/// it actually stored (Steam's leading-dot `.steamcommunity.com` domain, in practice) to delete the
/// right entry instead of silently no-op'ing on a freshly-constructed one that doesn't match - see
/// wry's `webview2::cookie_into_win32`. Best-effort per cookie (`let _ =`) - a delete failing for
/// one stale cookie shouldn't abort the whole retry attempt; worst case that one specific value
/// survives and the retry ends up back at the same "still logged out" outcome it would've reached
/// anyway without this function existing at all.
fn clear_stale_session_cookies(
    window: &WebviewWindow,
    label: &str,
    steam_id: &str,
) -> AppResult<()> {
    let Some(webview) = window.get_webview(label) else {
        return Ok(());
    };
    let cookies = webview
        .cookies_for_url(
            tauri::Url::parse("https://steamcommunity.com/").expect("static URL is always valid"),
        )
        .map_err(|e| AppError::SteamCommunitySessionFailed(e.to_string()))?;

    let sma_cookie_name = format!("steamMachineAuth{steam_id}");
    for cookie in cookies {
        let is_stale_session_cookie = matches!(cookie.name(), "sessionid" | "steamLoginSecure")
            || cookie.name() == sma_cookie_name;
        if is_stale_session_cookie {
            let _ = webview.delete_cookie(cookie);
        }
    }
    Ok(())
}

/// Automatically retrieves this account's Steam Community session cookies via a hidden webview.
/// Cookies persist on disk in this account's own per-steam-id WebView2 profile
/// (`session_data_dir` - still named for card farming, its first consumer, since the profile is
/// shared by every cookie-authenticated feature for the same account rather than one per feature),
/// so only the *first* call per account is likely to show a real, visible Steam login window -
/// every call after that finds the cookies already present and returns immediately, mirroring
/// `free_game_claim::ensure_store_session`'s same "transparent unless first-time" behavior (up to
/// and including the 5-minute sign-in timeout).
///
/// `force_relogin` is [`super::session`]'s silent-revalidate retry only - it clears this profile's
/// stale `sessionid`/`steamLoginSecure`/`steamMachineAuth{steam_id}` cookies first
/// ([`clear_stale_session_cookies`]) so the check below can't just re-find the same values
/// `validate` already confirmed are dead; any *other* persistent Steam login state the profile
/// still holds is left untouched, so navigating still resolves silently (no visible window) if the
/// browser-level Steam session underneath is actually still alive.
pub async fn acquire(
    app_handle: &AppHandle,
    steam_id: &str,
    force_relogin: bool,
) -> AppResult<SteamCookies> {
    let label = format!("card-farming-session-{steam_id}");
    let data_directory = session_data_dir(app_handle, steam_id)?;

    let window = tauri::webview::WebviewWindowBuilder::new(
        app_handle,
        &label,
        WebviewUrl::External(LOGIN_URL.parse().expect("static URL is always valid")),
    )
    .title("Steam Community Sign-In")
    .inner_size(800.0, 700.0)
    .visible(false)
    .data_directory(data_directory)
    .build()
    .map_err(|e| AppError::SteamCommunitySessionFailed(e.to_string()))?;

    if force_relogin {
        clear_stale_session_cookies(&window, &label, steam_id)?;
    }

    tokio::time::sleep(Duration::from_millis(500)).await;

    if let Some(cookies) = extract_cookies(&window, &label, steam_id)? {
        let _ = window.close();
        return Ok(cookies);
    }

    window
        .show()
        .map_err(|e| AppError::SteamCommunitySessionFailed(e.to_string()))?;

    let window_clone = window.clone();
    let (tx, mut rx) = tokio::sync::mpsc::channel(1);
    window.on_window_event(move |event| {
        if let tauri::WindowEvent::CloseRequested { .. } = event {
            let _ = tx.try_send(());
        }
    });

    let start = std::time::Instant::now();
    loop {
        if rx.try_recv().is_ok() {
            return Err(AppError::SteamCommunitySessionFailed(
                "sign-in window was closed before completing sign-in".to_string(),
            ));
        }
        if start.elapsed() > SESSION_POLL_TIMEOUT {
            let _ = window_clone.close();
            return Err(AppError::SteamCommunitySessionFailed(
                "timed out waiting for Steam Community sign-in".to_string(),
            ));
        }
        if let Some(cookies) = extract_cookies(&window_clone, &label, steam_id)? {
            let _ = window_clone.close();
            return Ok(cookies);
        }
        tokio::time::sleep(SESSION_POLL_INTERVAL).await;
    }
}
