//! Serves a plugin's pages, on an address of their own.
//!
//! **These pages must stay unable to reach the app.** Tauri counts every registered protocol as part
//! of the app, and on Windows puts its command functions into frames too, so the address alone gives
//! no protection. Two things do, and each was tested with the other switched off:
//!
//! - The frame is sandboxed without `allow-same-origin`, so its requests carry no origin and Tauri
//!   refuses them. Never add `allow-same-origin`, `allow-popups` or `allow-top-navigation`.
//! - The content policy below allows no connections at all. Requests go through the app instead.
//!
//! A page could still send data out by moving itself to another address. To stop that it's shown
//! inside a small page of ours ([`OUTER`]), whose own policy only lets its frame show plugin pages.

use tauri::http::{header, Request, Response, StatusCode};
use tauri::{Manager, UriSchemeContext, Wry};

use super::host::PluginHost;
use super::manifest::is_safe_path;
use super::permissions::{Grants, Permission};

pub const SCHEME: &str = "sgi-plugin";

const SDK: &str = include_str!("js/sdk.js");
const PAGE: &str = include_str!("js/page.js");
const OUTER: &str = include_str!("js/frame.html");
const KIT: &str = concat!(
    include_str!("js/kit.css"),
    "\n",
    include_str!("js/icons.css")
);

/// Where plugin pages are served from. Windows only has http(s) addresses for custom protocols.
#[cfg(windows)]
const ORIGIN: &str = "https://sgi-plugin.localhost";
#[cfg(not(windows))]
const ORIGIN: &str = "sgi-plugin:";

pub fn serve(context: UriSchemeContext<'_, Wry>, request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let path = request.uri().path().trim_start_matches('/');
    if path == "sgi.css" {
        return respond("text/css", "default-src 'none'", KIT.as_bytes().to_vec());
    }
    // `<plugin>/frame` is the outer page, `<plugin>/sgi.js` the API, `<plugin>/files/...` its files.
    let Some((id, rest)) = path.split_once('/') else {
        return not_found();
    };
    let Some((package, grants)) = context.app_handle().state::<PluginHost>().package(id) else {
        return not_found();
    };
    match rest {
        "frame" => respond("text/html", &outer_policy(), OUTER.as_bytes().to_vec()),
        "sgi.js" => respond(
            "text/javascript",
            "default-src 'none'",
            format!("{SDK}\n{PAGE}").into_bytes(),
        ),
        _ => {
            let file = rest
                .strip_prefix("files/")
                .filter(|file| is_safe_path(file))
                .and_then(|file| package.file(file).map(|contents| (file, contents)));
            let Some((file, contents)) = file else {
                return not_found();
            };
            let kind = content_type(file);
            let contents = if kind == "text/html" {
                with_api(id, contents)
            } else {
                contents.to_vec()
            };
            respond(kind, &page_policy(&grants), contents)
        }
    }
}

/// Puts the `sgi` object in every page, ahead of the page's own scripts.
fn with_api(id: &str, html: &[u8]) -> Vec<u8> {
    let script = format!("<script src=\"/{id}/sgi.js\"></script>");
    let html = String::from_utf8_lossy(html);
    let lower = html.to_ascii_lowercase();
    // After the doctype, which has to stay first for the page to lay out normally.
    let at = lower
        .find("<head>")
        .map(|start| start + "<head>".len())
        .or_else(|| {
            lower
                .starts_with("<!doctype")
                .then(|| lower.find('>').map(|end| end + 1))
                .flatten()
        })
        .unwrap_or(0);
    format!("{}{script}{}", &html[..at], &html[at..]).into_bytes()
}

fn outer_policy() -> String {
    format!("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src {ORIGIN}")
}

/// Pictures, sound and fonts may come from the hosts the plugin can already reach, and from Steam's
/// own picture servers, which every plugin showing a game or a friend needs.
fn page_policy(grants: &Grants) -> String {
    let hosts: String = grants
        .iter()
        .filter_map(|permission| match permission {
            // The one wildcard a policy can't express without also allowing the local network.
            Permission::Net(host) if host == "*" => Some(" https:".to_string()),
            Permission::Net(host) => Some(format!(" https://{host}")),
            _ => None,
        })
        .collect();
    let media = format!("{ORIGIN} data: blob: https://*.steamstatic.com{hosts}");
    format!(
        "default-src 'none'; script-src {ORIGIN} 'unsafe-inline' 'wasm-unsafe-eval' blob:; \
         style-src {ORIGIN} 'unsafe-inline'; img-src {media}; media-src {media}; font-src {media}; \
         worker-src blob:; form-action 'none'; base-uri 'none'; webrtc 'block'"
    )
}

pub fn content_type(file: &str) -> &'static str {
    match file.rsplit('.').next().unwrap_or_default() {
        "html" => "text/html",
        "js" | "mjs" => "text/javascript",
        "css" => "text/css",
        "json" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "wasm" => "application/wasm",
        "mp3" => "audio/mpeg",
        "ogg" => "audio/ogg",
        _ => "application/octet-stream",
    }
}

fn respond(kind: &str, policy: &str, body: Vec<u8>) -> Response<Vec<u8>> {
    Response::builder()
        .header(header::CONTENT_TYPE, format!("{kind}; charset=utf-8"))
        .header(header::CONTENT_SECURITY_POLICY, policy)
        // The pages have no origin, so without this they couldn't load their own modules and fonts.
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        // An update replaces files under the same address.
        .header(header::CACHE_CONTROL, "no-store")
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .body(body)
        .expect("fixed headers are valid")
}

fn not_found() -> Response<Vec<u8>> {
    Response::builder()
        .status(StatusCode::NOT_FOUND)
        .body(Vec::new())
        .expect("an empty response is valid")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_page_can_never_connect_anywhere_itself() {
        let grants = Grants::new(vec![
            "net:*".parse().unwrap(),
            "net:api.example.com".parse().unwrap(),
        ]);
        let policy = page_policy(&grants);
        assert!(policy.starts_with("default-src 'none'"));
        assert!(!policy.contains("connect-src"));
        assert!(!policy.contains("frame-src"));
        assert!(!policy.contains("'unsafe-eval'"));
        assert!(policy.contains("https://api.example.com"));
        assert!(policy.contains("form-action 'none'"));
    }

    #[test]
    fn the_api_goes_in_ahead_of_the_page() {
        let page = |html: &str| String::from_utf8(with_api("x", html.as_bytes())).unwrap();
        let script = "<script src=\"/x/sgi.js\"></script>";
        assert_eq!(
            page("<!DOCTYPE html><html><HEAD><title>é</title>"),
            format!("<!DOCTYPE html><html><HEAD>{script}<title>é</title>")
        );
        assert_eq!(
            page("<!doctype html><p>"),
            format!("<!doctype html>{script}<p>")
        );
        assert_eq!(page("<p>"), format!("{script}<p>"));
    }
}
