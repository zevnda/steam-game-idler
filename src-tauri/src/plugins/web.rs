//! Web requests for plugins: to the hosts they've been given, and to Steam's website and Web API as
//! the signed-in user.
//!
//! For Steam the app adds the sign-in itself and the plugin never sees it. That takes more
//! than leaving the cookies out: Steam also puts sign-in tokens in its pages' own source, so they're
//! blanked out of every response ([`hide_tokens`]).

use std::collections::BTreeMap;
use std::net::SocketAddr;
use std::sync::{Arc, LazyLock};
use std::time::Duration;

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use reqwest::{redirect, Method, Url};
use serde::{Deserialize, Serialize};

use super::permissions::{is_local_host, is_local_ip, Grants, Permission};
use super::{PluginError, PluginResult};

const DEFAULT_TIMEOUT: Duration = Duration::from_secs(30);
const MAX_TIMEOUT: Duration = Duration::from_secs(120);
const MAX_RESPONSE_BYTES: usize = 20 * 1024 * 1024;
const MAX_REDIRECTS: usize = 10;

const STEAM_HOSTS: [&str; 2] = ["steamcommunity.com", "store.steampowered.com"];
const STEAM_API_HOST: &str = "api.steampowered.com";

/// The same services `SteamMessagePolicy.cs` holds back, for the same reason: they sign in or out, or
/// hand out sign-in secrets.
const STEAM_BLOCKED_SERVICES: [&str; 7] = [
    "authentication",
    "authenticationsupport",
    "credentials",
    "embeddedclient",
    "oauthtoken",
    "offline",
    "secrets",
];

/// Pages that sign in or out, sign the user in to other sites, or show a key to their account.
const STEAM_BLOCKED_PAGES: [&str; 8] = [
    "apikey",
    "jwt",
    "login",
    "logout",
    "oauth",
    "openid",
    "registerkey",
    "revokekey",
];

const STEAM_CHAT_UPLOADS: [&str; 2] = ["/chat/beginfileupload", "/chat/commitfileupload"];

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Request {
    url: String,
    #[serde(default)]
    method: Option<String>,
    #[serde(default)]
    headers: BTreeMap<String, String>,
    #[serde(default)]
    body_b64: Option<String>,
    #[serde(default)]
    timeout_ms: Option<u64>,
}

impl Request {
    fn get(url: &str) -> Self {
        Self {
            url: url.to_string(),
            method: None,
            headers: BTreeMap::new(),
            body_b64: None,
            timeout_ms: None,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Response {
    status: u16,
    url: String,
    headers: BTreeMap<String, String>,
    body_b64: String,
}

/// The signed-in user's session on Steam's website.
#[derive(Clone)]
pub struct SteamSession {
    pub session_id: String,
    pub cookie_header: String,
    /// What the Web API takes instead of cookies.
    pub access_token: String,
}

pub async fn fetch(request: Request, grants: Grants) -> PluginResult<Response> {
    let url = parse_url(&request.url)?;
    check_host(&url, &grants)?;
    let allowed = Arc::new(move |url: &Url| check_host(url, &grants).is_ok());
    send(request, url, HeaderMap::new(), &["host"], allowed).await
}

/// What a request to Steam needs. The website is one permission to read and one to do anything. A Web
/// API service (`IEconService`) is the same service `steam.call` reaches, so it needs the same
/// permission: otherwise reading the website would be a way into, say, the user's messages.
pub fn steam_permission(request: &Request) -> PluginResult<Permission> {
    let url = parse_url(&request.url)?;
    if url.host_str() == Some(STEAM_API_HOST) {
        let interface = api_interface(&url).ok_or_else(cant_open)?;
        if let Some(service) = service_of(&interface) {
            return Ok(Permission::for_steam_method(service, &api_method(&url)));
        }
    }
    // Steam's own chat sends pictures through its website. It's the only way, and it's part of sending a
    // message, so it doesn't take the permission that also allows trading.
    if url.host_str() == Some("steamcommunity.com")
        && STEAM_CHAT_UPLOADS.contains(&url.path().trim_end_matches('/'))
    {
        return Ok(Permission::SteamService("FriendMessages".to_string()));
    }
    Ok(match method_of(request)?.as_str() {
        "GET" | "HEAD" => Permission::SteamWebRead,
        _ => Permission::SteamWeb,
    })
}

/// The second part of a Web API address, such as `GetTradeOffers`. Empty counts as changing something.
fn api_method(url: &Url) -> String {
    let path = urlencoding::decode(url.path()).unwrap_or_default();
    path.split('/')
        .filter(|part| !part.is_empty())
        .nth(1)
        .unwrap_or_default()
        .to_string()
}

/// The first part of a Web API address, such as `IEconService`.
fn api_interface(url: &Url) -> Option<String> {
    let path = urlencoding::decode(url.path()).ok()?;
    path.split('/')
        .find(|part| !part.is_empty())
        .filter(|part| part.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_'))
        .map(str::to_string)
}

fn service_of(interface: &str) -> Option<&str> {
    let start = interface.get(..1)?;
    let end = interface.len().checked_sub("Service".len())?;
    (start.eq_ignore_ascii_case("I")
        && end > 1
        && interface.get(end..)?.eq_ignore_ascii_case("Service"))
    .then(|| &interface[1..end])
}

pub async fn steam_fetch(mut request: Request, session: SteamSession) -> PluginResult<Response> {
    // Steam wants its session id repeated in the body or address of anything that changes something.
    // It's half of the sign-in, so the plugin writes a placeholder instead of knowing it.
    const PLACEHOLDER: &str = "{sessionid}";
    request.url = request.url.replace(PLACEHOLDER, &session.session_id);
    if let Some(body) = request.body_b64.as_mut() {
        let bytes = BASE64.decode(&*body).map_err(|_| bad("body"))?;
        // A form encodes the braces, so both spellings count.
        if let Ok(text) = String::from_utf8(bytes) {
            *body = BASE64.encode(
                text.replace(PLACEHOLDER, &session.session_id)
                    .replace("%7Bsessionid%7D", &session.session_id),
            );
        }
    }

    let mut url = parse_url(&request.url)?;
    if !is_allowed_steam_page(&url) {
        return Err(cant_open());
    }
    let mut signed_in = HeaderMap::new();
    let to_api = url.host_str() == Some(STEAM_API_HOST);
    if to_api {
        url.query_pairs_mut()
            .append_pair("access_token", &session.access_token);
    } else {
        signed_in.insert(
            reqwest::header::COOKIE,
            HeaderValue::from_str(&session.cookie_header).map_err(|_| bad("session"))?,
        );
    }
    let mut response = send(
        request,
        url,
        signed_in,
        // The last two would let a plugin receive a token in a form `hide_tokens` can't recognise:
        // compressed, or cut in half.
        &[
            "host",
            "cookie",
            "authorization",
            "accept-encoding",
            "range",
        ],
        // The Web API never needs to redirect, and its address holds the token.
        Arc::new(move |url: &Url| !to_api && is_allowed_steam_page(url)),
    )
    .await?;

    let body = BASE64
        .decode(&response.body_b64)
        .map_err(|_| bad("response"))?;
    response.body_b64 = BASE64.encode(hide_session(&body, &session));
    response.url =
        String::from_utf8_lossy(&hide_session(response.url.as_bytes(), &session)).into_owned();
    for value in response.headers.values_mut() {
        *value = String::from_utf8_lossy(&hide_session(value.as_bytes(), &session)).into_owned();
    }
    Ok(response)
}

/// Whether the account has a Steam Web API key, and what it's registered for. Never the key itself: with it, somebody can
/// watch the account's trade offers and swap them, which is why a key nobody made is worth a warning.
#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiKey {
    exists: bool,
    domain: Option<String>,
}

/// Plugins can't open this page themselves, because the key is on it.
const API_KEY_PAGE: &str = "https://steamcommunity.com/dev/apikey?l=english";

pub async fn api_key(session: &SteamSession) -> PluginResult<ApiKey> {
    let page = read_steam_page(API_KEY_PAGE, session).await?;
    parse_api_key(&page).ok_or_else(|| {
        PluginError::RequestFailed("Steam's API key page looks different".to_string())
    })
}

/// `None` if it isn't clear, which must not count as having no key.
fn parse_api_key(page: &str) -> Option<ApiKey> {
    static KEY: LazyLock<regex::Regex> =
        LazyLock::new(|| regex::Regex::new(r"Key:\s*[0-9A-Fa-f]{32}").expect("static pattern"));
    static DOMAIN: LazyLock<regex::Regex> =
        LazyLock::new(|| regex::Regex::new(r"Domain Name:\s*([^<\s]+)").expect("static pattern"));
    if KEY.is_match(page) {
        return Some(ApiKey {
            exists: true,
            domain: DOMAIN.captures(page).map(|found| found[1].to_string()),
        });
    }
    // The form to make one, or being told that this account can't have one.
    ["registerkey", "Access Denied"]
        .iter()
        .any(|sign| page.contains(sign))
        .then_some(ApiKey {
            exists: false,
            domain: None,
        })
}

async fn read_steam_page(address: &str, session: &SteamSession) -> PluginResult<String> {
    let cookie = HeaderValue::from_str(&session.cookie_header).map_err(|_| bad("session"))?;
    let signed_in = HeaderMap::from_iter([(reqwest::header::COOKIE, cookie)]);
    let steam_only = Arc::new(|url: &Url| url.host_str() == Some(STEAM_HOSTS[0]));
    let request = Request::get(address);
    let reply = send(request, parse_url(address)?, signed_in, &[], steam_only).await?;
    if reply.status != 200 {
        let problem = format!("Steam answered {}", reply.status);
        return Err(PluginError::RequestFailed(problem));
    }
    let body = BASE64.decode(reply.body_b64).map_err(|_| bad("response"))?;
    Ok(String::from_utf8_lossy(&body).into_owned())
}

/// A device or browser that's signed in to the account. Steam's own list also has IP addresses, which are left out.
#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Device {
    /// Only good for telling them apart.
    id: String,
    name: String,
    /// The one SGI is using.
    is_current: bool,
    /// Unix seconds, 0 if Steam doesn't say.
    first_seen: u64,
    last_seen: u64,
    country: Option<String>,
    city: Option<String>,
}

pub async fn devices(session: &SteamSession) -> PluginResult<Vec<Device>> {
    const ADDRESS: &str = "https://api.steampowered.com/IAuthenticationService/EnumerateTokens/v1/";
    let mut url = parse_url(ADDRESS)?;
    url.query_pairs_mut()
        .append_pair("access_token", &session.access_token);
    let request = Request {
        method: Some("POST".to_string()),
        ..Request::get(ADDRESS)
    };
    let empty = HeaderMap::from_iter([(
        reqwest::header::CONTENT_LENGTH,
        HeaderValue::from_static("0"),
    )]);
    // Its address holds the token, so it goes nowhere else.
    let reply = send(request, url, empty, &[], Arc::new(|_: &Url| false)).await?;
    if reply.status != 200 {
        let problem = format!("Steam answered {}", reply.status);
        return Err(PluginError::RequestFailed(problem));
    }
    let body = BASE64.decode(reply.body_b64).map_err(|_| bad("response"))?;
    parse_devices(&body)
        .ok_or_else(|| PluginError::RequestFailed("Steam's answer looks different".to_string()))
}

fn parse_devices(body: &[u8]) -> Option<Vec<Device>> {
    let reply: serde_json::Value = serde_json::from_slice(body).ok()?;
    let reply = reply.get("response")?;
    let current = reply["requesting_token"].as_str().unwrap_or_default();
    let devices = reply["refresh_tokens"].as_array()?.iter().map(|device| {
        let id = device["token_id"].as_str().unwrap_or_default().to_string();
        let text = |value: &serde_json::Value| {
            let text = value.as_str().filter(|text| !text.is_empty());
            text.map(str::to_string)
        };
        let last = &device["last_seen"];
        Device {
            is_current: !id.is_empty() && id == current,
            id,
            name: text(&device["token_description"]).unwrap_or_default(),
            first_seen: device["first_seen"]["time"].as_u64().unwrap_or_default(),
            last_seen: last["time"].as_u64().unwrap_or_default(),
            country: text(&last["country"]),
            city: text(&last["city"]),
        }
    });
    Some(devices.collect())
}

fn hide_session(text: &[u8], session: &SteamSession) -> Vec<u8> {
    let text = hide_tokens(text);
    let Ok(text) = String::from_utf8(text.clone()) else {
        return text;
    };
    text.replace(&session.session_id, "{sessionid}")
        .into_bytes()
}

/// Every token Steam signs in with is a JWT: three base64url parts, the first starting `ey`.
fn hide_tokens(text: &[u8]) -> Vec<u8> {
    static TOKEN: LazyLock<regex::bytes::Regex> = LazyLock::new(|| {
        regex::bytes::Regex::new(
            r"(?-u)ey[A-Za-z0-9_-]{8,}(?:\.|%2[eE])[A-Za-z0-9_-]{8,}(?:\.|%2[eE])[A-Za-z0-9_-]{16,}",
        )
        .expect("static pattern")
    });
    TOKEN.replace_all(text, &b"hidden"[..]).into_owned()
}

fn is_allowed_steam_page(url: &Url) -> bool {
    let known_host = match url.host_str() {
        Some(STEAM_API_HOST) => api_interface(url).is_some_and(|interface| {
            !service_of(&interface).is_some_and(|service| {
                STEAM_BLOCKED_SERVICES.contains(&service.to_ascii_lowercase().as_str())
            })
        }),
        Some(host) => STEAM_HOSTS.contains(&host),
        None => false,
    };
    let path = urlencoding::decode(url.path())
        .map(|path| path.to_ascii_lowercase())
        .unwrap_or_default();
    // An unreadable path decodes to nothing and is refused with the rest.
    url.scheme() == "https"
        && url.port().is_none()
        && known_host
        && !path.is_empty()
        && !path
            .split(['/', '\\'])
            .any(|part| STEAM_BLOCKED_PAGES.contains(&part))
}

fn check_host(url: &Url, grants: &Grants) -> PluginResult<()> {
    let host = url.host_str().ok_or_else(|| bad("url"))?;
    grants.require(Permission::Net(host.to_string()))
}

fn parse_url(url: &str) -> PluginResult<Url> {
    Url::parse(url)
        .ok()
        .filter(|url| matches!(url.scheme(), "http" | "https"))
        .ok_or_else(|| bad("url"))
}

fn method_of(request: &Request) -> Result<String, PluginError> {
    let method = request
        .method
        .as_deref()
        .unwrap_or("GET")
        .to_ascii_uppercase();
    match method.as_str() {
        "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE" | "OPTIONS" => Ok(method),
        _ => Err(bad("method")),
    }
}

async fn send(
    request: Request,
    url: Url,
    extra: HeaderMap,
    refused_headers: &[&str],
    allowed: Arc<dyn Fn(&Url) -> bool + Send + Sync>,
) -> PluginResult<Response> {
    let method = Method::from_bytes(method_of(&request)?.as_bytes()).map_err(|_| bad("method"))?;
    let mut headers = HeaderMap::new();
    for (name, value) in &request.headers {
        let name = HeaderName::from_bytes(name.as_bytes()).map_err(|_| bad("header"))?;
        if refused_headers.contains(&name.as_str()) {
            return Err(PluginError::InvalidArgument(format!(
                "the \"{name}\" header can't be set"
            )));
        }
        headers.insert(
            name,
            HeaderValue::from_str(value).map_err(|_| bad("header"))?,
        );
    }
    headers.extend(extra);
    let body = match &request.body_b64 {
        Some(body) => BASE64.decode(body).map_err(|_| bad("body"))?,
        None => Vec::new(),
    };
    let timeout = request
        .timeout_ms
        .map_or(DEFAULT_TIMEOUT, Duration::from_millis)
        .min(MAX_TIMEOUT);

    // Every hop is checked, or an allowed host could forward the request to one that isn't.
    let redirects = redirect::Policy::custom(move |attempt| {
        if attempt.previous().len() >= MAX_REDIRECTS || !allowed(attempt.url()) {
            attempt.stop()
        } else {
            attempt.follow()
        }
    });
    let failed = |e: reqwest::Error| {
        // `without_url`, because the address may hold something private.
        PluginError::RequestFailed(e.without_url().to_string())
    };
    let client = reqwest::Client::builder()
        .user_agent(concat!(
            "Mozilla/5.0 SteamGameIdler/",
            env!("CARGO_PKG_VERSION")
        ))
        .dns_resolver(Arc::new(PublicDns))
        .redirect(redirects)
        .timeout(timeout)
        .build()
        .map_err(failed)?;
    let mut response = client
        .request(method, url)
        .headers(headers)
        .body(body)
        .send()
        .await
        .map_err(failed)?;

    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(failed)? {
        if body.len() + chunk.len() > MAX_RESPONSE_BYTES {
            return Err(PluginError::RequestFailed(
                "the response is larger than 20 MB".to_string(),
            ));
        }
        body.extend_from_slice(&chunk);
    }
    Ok(Response {
        status: response.status().as_u16(),
        url: response.url().to_string(),
        headers: response
            .headers()
            .iter()
            // Steam renews its sign-in through this one.
            .filter(|(name, _)| *name != reqwest::header::SET_COOKIE)
            .map(|(name, value)| {
                let value = String::from_utf8_lossy(value.as_bytes()).into_owned();
                (name.to_string(), value)
            })
            .collect(),
        body_b64: BASE64.encode(body),
    })
}

/// Looks names up as usual, but drops answers on this computer or the local network unless the name
/// itself is a local one, which takes its own permission. Without this, any public name pointed at
/// 192.168.1.1 would reach the user's router.
struct PublicDns;

impl reqwest::dns::Resolve for PublicDns {
    fn resolve(&self, name: reqwest::dns::Name) -> reqwest::dns::Resolving {
        Box::pin(async move {
            let addresses = find_addresses(name.as_str(), 0).await?;
            Ok(Box::new(addresses.into_iter()) as reqwest::dns::Addrs)
        })
    }
}

/// See [`PublicDns`].
pub async fn find_addresses(host: &str, port: u16) -> std::io::Result<Vec<SocketAddr>> {
    // An address in a URL has brackets around it when it's IPv6.
    let bare = host.trim_start_matches('[').trim_end_matches(']');
    let allow_local = is_local_host(host);
    let addresses: Vec<SocketAddr> = tokio::net::lookup_host((bare, port))
        .await?
        .filter(|address| allow_local || !is_local_ip(address.ip()))
        .collect();
    if addresses.is_empty() {
        return Err(std::io::Error::other(
            "this name only points at the local network",
        ));
    }
    Ok(addresses)
}

fn cant_open() -> PluginError {
    PluginError::InvalidArgument("steam.fetch can't open this address".to_string())
}

fn bad(what: &str) -> PluginError {
    PluginError::InvalidArgument(format!("invalid {what}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn steam_page(url: &str) -> bool {
        is_allowed_steam_page(&Url::parse(url).unwrap())
    }

    #[test]
    fn an_api_key_is_seen_but_never_told() {
        let key = "0123456789ABCDEF0123456789ABCDEF";
        let page = format!(
            "<h2>Your Steam Web API Key</h2><p>Key: {key}</p><p>Domain Name: example.com</p>"
        );
        let found = parse_api_key(&page).unwrap();
        assert!(found.exists);
        assert_eq!(found.domain.as_deref(), Some("example.com"));
        assert!(!serde_json::to_string(&found).unwrap().contains(key));

        let form = r#"<form action="https://steamcommunity.com/dev/registerkey">"#;
        assert!(!parse_api_key(form).unwrap().exists);
        // Never "no key" for a page that says something else, such as an error.
        assert_eq!(parse_api_key("<h1>Something went wrong</h1>"), None);
    }

    #[test]
    fn devices_come_without_ip_addresses() {
        let reply = br#"{"response":{"requesting_token":"2","refresh_tokens":[
            {"token_id":"1","token_description":"Phone","first_seen":{"time":5},"last_seen":{"time":9,"ip":{"v4":16909060},"country":"AU","city":"Perth"}},
            {"token_id":"2","token_description":"PC"}]}}"#;
        let devices = parse_devices(reply).unwrap();
        assert_eq!(devices.len(), 2);
        assert_eq!(
            (devices[0].name.as_str(), devices[0].last_seen),
            ("Phone", 9)
        );
        assert_eq!(devices[0].city.as_deref(), Some("Perth"));
        assert_eq!(
            (devices[0].is_current, devices[1].is_current),
            (false, true)
        );
        assert!(!serde_json::to_string(&devices)
            .unwrap()
            .contains("16909060"));
        assert!(parse_devices(b"{}").is_none());
    }

    #[test]
    fn only_steams_own_pages_get_the_sign_in() {
        assert!(steam_page("https://steamcommunity.com/my/tradeoffers/"));
        assert!(steam_page("https://store.steampowered.com/points/shop"));
        for url in [
            "http://steamcommunity.com/my/",
            "https://steamcommunity.com:444/",
            "https://steamcommunity.com.evil.net/",
            "https://evil.net/steamcommunity.com",
            "https://steamcommunity.com@evil.net/",
            "https://login.steampowered.com/jwt/refresh",
            "https://steamcommunity.com/dev/apikey",
            "https://steamcommunity.com/dev/%61pikey",
            "https://steamcommunity.com//dev//APIKEY/",
            "https://steamcommunity.com/dev/registerkey",
            "https://steamcommunity.com/openid/login?x=1",
            "https://store.steampowered.com/logout/",
            "https://steamcommunity.com/x/..%2flogin",
            "https://api.steampowered.com/IAuthenticationService/GenerateAccessTokenForApp/v1/",
            "https://api.steampowered.com//iauthenticationSERVICE/x/v1/",
            "https://api.steampowered.com/%49AuthenticationService/x/v1/",
            "https://api.steampowered.com/IOfflineService/GetOfflineLogonTicket/v1/",
            "https://api.steampowered.com/",
        ] {
            assert!(!steam_page(url), "{url} was allowed");
        }
    }

    #[test]
    fn a_web_api_service_needs_its_own_permission() {
        let needs = |method: &str, url: &str| {
            let request: Request =
                serde_json::from_value(serde_json::json!({ "url": url, "method": method }))
                    .unwrap();
            steam_permission(&request).map(|permission| permission.to_string())
        };
        let api = |path: &str| format!("https://api.steampowered.com/{path}");
        let is = |permission: &str| Ok(permission.to_string());
        assert_eq!(
            needs("GET", &api("IEconService/GetTradeOffers/v1/")),
            is("steam:Econ")
        );
        assert_eq!(
            needs("POST", &api("IEconService/DeclineTradeOffer/v1/")),
            is("steam:Econ")
        );
        assert_eq!(
            needs("GET", &api("/%49FriendMessagesService/x")),
            is("steam:FriendMessages")
        );
        assert_eq!(
            needs("GET", &api("ITwoFactorService/QueryStatus/v1")),
            is("steam-guard")
        );
        assert_eq!(
            needs("GET", &api("ISteamUser/GetFriendList/v1")),
            is("steam-web-read")
        );
        assert_eq!(needs("POST", &api("ISteamUser/x/v1")), is("steam-web"));
        assert_eq!(
            needs("GET", "https://steamcommunity.com/my"),
            is("steam-web-read")
        );
        let chat = "https://steamcommunity.com/chat";
        assert_eq!(
            needs("POST", &format!("{chat}/beginfileupload/?l=english")),
            is("steam:FriendMessages")
        );
        assert_eq!(
            needs("POST", &format!("{chat}/commitfileupload/../../market/x")),
            is("steam-web")
        );
        assert!(needs("GET", &api("IEcon%2FService/x")).is_ok());
        assert!(needs("GET", &api("I..Service/x")).is_err());
    }

    #[test]
    fn sign_in_tokens_and_session_ids_are_hidden() {
        let session = SteamSession {
            session_id: "abc123def456".to_string(),
            cookie_header: String::new(),
            access_token: String::new(),
        };
        let token = "eyAidHlwIjogIkpXVCIsIC.eyAiaXNzIjogInI6MDAw.c2lnbmF0dXJlc2lnbmF0dXJl-_x";
        let page = format!(
            r#"<div data-config="{{&quot;webapi_token&quot;:&quot;{token}&quot;}}">g_sessionID = "abc123def456"; 765%7C%7C{}</div>"#,
            token.replace('.', "%2E")
        );
        let hidden = String::from_utf8(hide_session(page.as_bytes(), &session)).unwrap();
        assert!(!hidden.contains("eyA"), "{hidden}");
        assert!(!hidden.contains("abc123def456"));
        assert!(hidden.contains("{sessionid}"));
        assert!(hidden.starts_with("<div data-config="));
        // Ordinary text and binary data come through untouched.
        for plain in [&b"they.were.eyeing.it"[..], &[0xff, 0x00, 0x65, 0x79][..]] {
            assert_eq!(hide_session(plain, &session), plain);
        }
    }

    #[tokio::test]
    async fn hosts_outside_the_permission_are_never_contacted() {
        let request = |url: &str| Request {
            url: url.to_string(),
            method: None,
            headers: BTreeMap::new(),
            body_b64: None,
            timeout_ms: Some(2000),
        };
        let grants = Grants::new(vec!["net:api.example.com".parse().unwrap()]);
        for url in [
            "https://example.com/",
            "http://127.0.0.1/",
            "http://localhost:3000/",
        ] {
            assert!(matches!(
                fetch(request(url), grants.clone()).await,
                Err(PluginError::PermissionDenied(_))
            ));
        }
        assert!(fetch(request("file:///C:/x"), grants).await.is_err());
    }

    /// A server on this computer that answers every request with `response`, for `count` requests.
    fn serve(response: String, count: usize) -> u16 {
        use std::io::{Read, Write};
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        std::thread::spawn(move || {
            for stream in listener.incoming().take(count) {
                let mut stream = stream.unwrap();
                let _ = stream.read(&mut [0; 4096]);
                let _ = stream.write_all(response.as_bytes());
            }
        });
        port
    }

    #[tokio::test]
    async fn a_redirect_cant_leave_the_permission_and_cookies_are_dropped() {
        let target = serve(
            "HTTP/1.1 200 OK\r\ncontent-length: 6\r\n\r\nsecret".into(),
            1,
        );
        let port = serve(
            format!("HTTP/1.1 302 Found\r\nlocation: http://127.0.0.1:{target}/\r\nset-cookie: a=b\r\ncontent-length: 0\r\n\r\n"),
            1,
        );
        let grants = Grants::new(vec!["net:localhost".parse().unwrap()]);
        let response = fetch(
            Request {
                url: format!("http://localhost:{port}/"),
                method: None,
                headers: BTreeMap::new(),
                body_b64: None,
                timeout_ms: Some(5000),
            },
            grants,
        )
        .await
        .unwrap();
        assert_eq!(response.status, 302);
        assert_eq!(response.body_b64, "");
        assert!(!response.headers.contains_key("set-cookie"));
    }
}
