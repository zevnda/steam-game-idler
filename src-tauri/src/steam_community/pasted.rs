//! Cookies the user pasted: tidies them up, and explains it when Steam refuses them.
//!
//! [`refused`] works out why Steam Community refused a cookie the user pasted, for the log file and the message on screen. Steam's own
//! answer doesn't tell: it says "signed out" (`steamLoginSecure=deleted`) to a value of the wrong
//! shape too, and nothing at all to a cookie copied from the Steam store.
//!
//! `steamLoginSecure` is `{steamId}||{token}` (usually URL-encoded), and the token is a JWT: signed,
//! but readable by anyone who has it. Nothing here refuses a cookie by itself, since Steam can change
//! the format at any time.

use std::fmt;
use std::sync::LazyLock;

use base64::prelude::{Engine as _, BASE64_URL_SAFE_NO_PAD};
use regex::Regex;
use serde::Deserialize;

use super::{session, SteamCookies};
use crate::error::AppError;

const COMMUNITY_AUDIENCE: &str = "web:community";
const STEAM_ID_LENGTH: usize = 17;

static COOKIE_VALUE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"([0-9]{17})\s*(?:%7[Cc]%7[Cc]|\|\|)\s*([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)",
    )
    .expect("static regex is always valid")
});

/// Takes the value out of whatever was copied with it: quotes, spaces, `steamLoginSecure=` or the
/// whole row of the browser's cookie list. Steam refuses the cookie with any of those around it.
/// Something that doesn't look like the cookie at all is left as it is.
fn clean_login(pasted: &str) -> String {
    match COOKIE_VALUE.captures(pasted) {
        Some(found) => format!("{}%7C%7C{}", &found[1], &found[2]),
        None => pasted.trim().to_string(),
    }
}

/// The cookie set to use for what the user pasted. `sessionid` is just a CSRF double-submit token:
/// Steam only checks that it matches the cookie (see [`session::generate_session_id`]), so the user
/// isn't asked for one and whatever the frontend sent in its place is never used.
pub(super) fn prepare(cookies: SteamCookies) -> SteamCookies {
    SteamCookies {
        sid: session::generate_session_id(),
        sls: clean_login(&cookies.sls),
        ..cookies
    }
}

#[derive(Debug, PartialEq)]
enum Reason {
    Unreadable,
    WrongAccount,
    WrongSite(String),
    Expired,
    SignedOut,
}

impl Reason {
    /// The frontend treats every `steam_community_session_` code as cookies that don't work
    fn code(&self) -> Option<&'static str> {
        match self {
            Self::Unreadable => Some("steam_community_session_incomplete"),
            Self::WrongAccount => Some("steam_community_session_wrong_account"),
            Self::WrongSite(_) => Some("steam_community_session_wrong_site"),
            Self::Expired | Self::SignedOut => None,
        }
    }
}

/// Never includes any part of the cookie itself, since whoever has it can use the account.
impl fmt::Display for Reason {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Unreadable => write!(f, "incomplete or not a steamLoginSecure value"),
            Self::WrongAccount => write!(f, "belongs to another Steam account"),
            Self::WrongSite(site) => write!(f, "copied from another Steam site ({site})"),
            Self::Expired => write!(f, "expired"),
            Self::SignedOut => write!(f, "looks fine, Steam may have signed it out"),
        }
    }
}

#[derive(Deserialize)]
struct Claims {
    #[serde(default)]
    aud: Vec<String>,
    exp: Option<i64>,
}

fn read_claims(token: &str) -> Option<Claims> {
    let mut parts = token.split('.');
    let (header, payload, signature) = (parts.next()?, parts.next()?, parts.next()?);
    BASE64_URL_SAFE_NO_PAD.decode(header).ok()?;
    // An Ed25519 signature is 64 bytes. A shorter one means the end of the cookie is missing.
    let signature = BASE64_URL_SAFE_NO_PAD.decode(signature).ok()?;
    if signature.len() < 64 || parts.next().is_some() {
        return None;
    }
    serde_json::from_slice(&BASE64_URL_SAFE_NO_PAD.decode(payload).ok()?).ok()
}

fn find_reason(steam_id: &str, steam_login_secure: &str, now: i64) -> Reason {
    let value = steam_login_secure.replace("%7C", "|").replace("%7c", "|");
    let Some((owner, token)) = value.split_once("||") else {
        return Reason::Unreadable;
    };
    let Some(claims) = read_claims(token) else {
        return Reason::Unreadable;
    };
    // Pasted with its name in front, or without the first few digits
    if owner.len() != STEAM_ID_LENGTH || !owner.bytes().all(|byte| byte.is_ascii_digit()) {
        return Reason::Unreadable;
    }
    if owner != steam_id {
        return Reason::WrongAccount;
    }
    // Only a token made for one site names it (`web:store`), so one without any isn't held against it
    if !claims.aud.iter().any(|aud| aud == COMMUNITY_AUDIENCE) {
        if let Some(site) = claims.aud.iter().find(|aud| aud.starts_with("web:")) {
            return Reason::WrongSite(site.clone());
        }
    }
    if claims.exp.is_some_and(|expires| expires <= now) {
        return Reason::Expired;
    }
    Reason::SignedOut
}

/// Logs why a pasted cookie set was probably refused, and gives the error to show for it: one that
/// says what to do differently, or `otherwise` if the cookies themselves don't tell.
pub(super) fn refused(steam_id: &str, cookies: &SteamCookies, otherwise: AppError) -> AppError {
    let reason = find_reason(steam_id, &cookies.sls, chrono::Utc::now().timestamp());
    tracing::warn!(
        steam_id,
        %reason,
        length = cookies.sls.len(),
        has_machine_auth = cookies.sma.is_some(),
        "steam community: pasted cookies refused"
    );
    match reason.code() {
        Some(code) => AppError::SteamCookiesRefused(code),
        None => otherwise,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ACCOUNT: &str = "76561197960287930";
    const NOW: i64 = 1_800_000_000;

    fn cookie(claims: &str) -> String {
        let encode = |bytes: &[u8]| BASE64_URL_SAFE_NO_PAD.encode(bytes);
        format!(
            "{ACCOUNT}%7C%7C{}.{}.{}",
            encode(br#"{"typ":"JWT","alg":"EdDSA"}"#),
            encode(claims.as_bytes()),
            encode(&[7; 64])
        )
    }

    fn community(expires: i64) -> String {
        cookie(&format!(r#"{{"aud":["web:community"],"exp":{expires}}}"#))
    }

    #[test]
    fn finds_the_value_in_what_was_pasted() {
        let good = community(NOW + 60);
        for pasted in [
            good.clone(),
            good.replace("%7C", "|"),
            good.replace("%7C%7C", "%7C%7C "),
            format!(" \"{good}\"\n"),
            format!("steamLoginSecure={good};"),
            format!("steamLoginSecure\t{good}\tsteamcommunity.com\t/"),
        ] {
            assert_eq!(clean_login(&pasted), good, "{pasted}");
        }
        assert_eq!(clean_login(" something else "), "something else");
    }

    #[test]
    fn only_says_what_is_wrong_when_the_cookie_shows_it() {
        let code = |sls: String| {
            let cookies = SteamCookies {
                sid: String::new(),
                sls,
                sma: None,
            };
            let expired = AppError::SteamCommunitySessionExpired(ACCOUNT.to_string());
            refused(ACCOUNT, &cookies, expired).code()
        };
        let store = cookie(r#"{"aud":["web:store"]}"#);
        assert_eq!(code(store), "steam_community_session_wrong_site");
        assert_eq!(code("hello".into()), "steam_community_session_incomplete");
        // Expired, so copying it again is all there is to say
        assert_eq!(code(community(1)), "steam_community_session_expired");
    }

    #[test]
    fn a_good_looking_cookie_was_signed_out() {
        let good = community(NOW + 60);
        assert_eq!(find_reason(ACCOUNT, &good, NOW), Reason::SignedOut);
        let decoded = good.replace("%7C", "|");
        assert_eq!(find_reason(ACCOUNT, &decoded, NOW), Reason::SignedOut);
    }

    #[test]
    fn tells_a_store_cookie_apart() {
        let store = cookie(r#"{"aud":["web:store"],"exp":1900000000}"#);
        assert_eq!(
            find_reason(ACCOUNT, &store, NOW),
            Reason::WrongSite("web:store".to_string())
        );
        // What SGI's own Steam connection makes, which works on every site
        let own = cookie(r#"{"aud":["web","client"],"exp":1900000000}"#);
        assert_eq!(find_reason(ACCOUNT, &own, NOW), Reason::SignedOut);
    }

    #[test]
    fn tells_another_account_and_an_old_cookie_apart() {
        let good = community(NOW + 60);
        assert_eq!(
            find_reason("76561197960287931", &good, NOW),
            Reason::WrongAccount
        );
        assert_eq!(
            find_reason(ACCOUNT, &community(NOW - 1), NOW),
            Reason::Expired
        );
    }

    #[test]
    fn anything_badly_copied_is_unreadable() {
        let good = community(NOW + 60);
        for length in [0, 5, 20, 60, 100, good.len() - 10] {
            assert_eq!(
                find_reason(ACCOUNT, &good[..length], NOW),
                Reason::Unreadable,
                "{length}"
            );
        }
        for wrong in [
            good[5..].to_string(),
            format!("steamLoginSecure={good}"),
            format!("\"{good}\""),
            good.replace("%7C%7C", "%7C%7C "),
        ] {
            assert_eq!(find_reason(ACCOUNT, &wrong, NOW), Reason::Unreadable);
        }
    }
}
