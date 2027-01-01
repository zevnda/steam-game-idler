//! "Sign in through Steam" (OpenID) without a browser: the page a website would send the user to is read and
//! confirmed here, with the account's own Steam session. What comes back only says whose account it is, and only to the
//! one address it was made for.

use std::collections::HashMap;
use std::time::Duration;

use reqwest::header::{CONTENT_TYPE, LOCATION, ORIGIN};
use reqwest::{redirect, Url};
use scraper::{Html, Selector};

pub use super::client::Start;
use super::client::{self, Joined};
use crate::error::{AppError, AppResult};
use crate::steam_agent::AgentManager;
use crate::steam_community::{cookie_header, session, steam_session_client_builder, SteamCookies};

const LOGIN: &str = "https://steamcommunity.com/openid/login";
const STEAM: &str = "https://steamcommunity.com";
const SPEC: &str = "http://specs.openid.net/auth/2.0";
/// Lets Steam fill in who it is.
const ANYONE: &str = "http://specs.openid.net/auth/2.0/identifier_select";
/// The server takes 10 requests a minute from one address.
const JOIN_ATTEMPTS: u32 = 6;
const JOIN_RETRY_DELAY: Duration = Duration::from_millis(1200);

pub async fn join(agents: &AgentManager, username: &str, steam_id: &str) -> AppResult<Joined> {
    let cookies = session::derive_from_agent_session(agents, username).await?;
    let start = client::start().await?;
    let proof = proof(&cookies, steam_id, &start).await?;
    // Steam turns away some of the addresses our server asks it from, and a new request usually comes from another. The
    // proof is still good then, because Steam never looked at it.
    let mut attempt = 1;
    loop {
        match client::join(&proof).await {
            Err(AppError::LeaderboardUnavailable(e)) if attempt < JOIN_ATTEMPTS => {
                tracing::info!(steam_id, attempt, error = %e, "leaderboard: asking again");
                tokio::time::sleep(JOIN_RETRY_DELAY).await;
                attempt += 1;
            }
            result => return result,
        }
    }
}

/// Also used by `cloud`, for its own server.
pub async fn proof(
    cookies: &SteamCookies,
    steam_id: &str,
    start: &Start,
) -> AppResult<HashMap<String, String>> {
    // The proof is in the address Steam redirects to, which must not be opened: it only works once.
    let client = steam_session_client_builder(&cookie_header(steam_id, cookies))
        .https_only(true)
        .redirect(redirect::Policy::none())
        .build()
        .map_err(failed)?;

    let address = Url::parse_with_params(
        LOGIN,
        [
            ("openid.ns", SPEC),
            ("openid.mode", "checkid_setup"),
            ("openid.return_to", &start.return_to),
            ("openid.realm", &start.realm),
            ("openid.identity", ANYONE),
            ("openid.claimed_id", ANYONE),
        ],
    )
    .map_err(|e| AppError::LeaderboardUnavailable(e.to_string()))?;
    let page = client.get(address).send().await.map_err(failed)?;
    let fields = form_fields(&page.text().await.map_err(failed)?);
    if fields.is_empty() {
        return Err(unexpected("no form to confirm, probably not signed in"));
    }

    // Steam ignores this one unless it's sent the way its page does.
    let boundary = format!("sgi{}", session::generate_session_id());
    let answer = client
        .post(LOGIN)
        .header(
            CONTENT_TYPE,
            format!("multipart/form-data; boundary={boundary}"),
        )
        .header(ORIGIN, STEAM)
        .body(multipart(&fields, &boundary))
        .send()
        .await
        .map_err(failed)?;
    let back = answer
        .headers()
        .get(LOCATION)
        .and_then(|address| address.to_str().ok())
        .filter(|address| address.starts_with(&start.return_to))
        .and_then(|address| Url::parse(address).ok())
        .ok_or_else(|| unexpected("it didn't send the proof back"))?;
    Ok(back
        .query_pairs()
        .into_owned()
        .filter(|(name, _)| name.starts_with("openid."))
        .collect())
}

fn form_fields(html: &str) -> Vec<(String, String)> {
    let inputs = Selector::parse("form#openidForm input[name]").expect("static selector is valid");
    Html::parse_document(html)
        .select(&inputs)
        .filter_map(|input| {
            let name = input.value().attr("name")?;
            let value = input.value().attr("value").unwrap_or_default();
            Some((name.to_string(), value.to_string()))
        })
        .collect()
}

fn multipart(fields: &[(String, String)], boundary: &str) -> String {
    let mut body = String::new();
    for (name, value) in fields {
        body += &format!(
            "--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n"
        );
    }
    body + &format!("--{boundary}--\r\n")
}

fn failed(e: reqwest::Error) -> AppError {
    // The address has the request to Steam in it, which is no use in a log.
    AppError::LeaderboardUnavailable(e.without_url().to_string())
}

fn unexpected(problem: &str) -> AppError {
    AppError::LeaderboardUnavailable(format!("Steam's sign-in page: {problem}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_steams_form_and_sends_it_back_the_same() {
        let html = r#"<form id="other"><input name="x" value="1"></form>
            <form id="openidForm" method="POST"><input type="hidden" name="openid.mode" value="checkid_setup">
            <input name="nonce" value="a&amp;b"><input type="submit" value="Sign In"></form>"#;
        let fields = form_fields(html);
        assert_eq!(
            fields,
            [
                ("openid.mode".into(), "checkid_setup".into()),
                ("nonce".into(), "a&b".into())
            ]
        );
        assert_eq!(
            multipart(&fields[1..], "B"),
            "--B\r\nContent-Disposition: form-data; name=\"nonce\"\r\n\r\na&b\r\n--B--\r\n"
        );
    }
}
