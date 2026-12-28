//! Requests to the leaderboard server.

use std::collections::{BTreeMap, HashMap};
use std::time::Duration;

use chrono::NaiveDate;
use reqwest::{Client, RequestBuilder, StatusCode};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::Boards;
use crate::error::{AppError, AppResult};
use crate::history::Scores;

const SERVER: &str = "https://leaderboard.cdn-steamgameidler.com";
const TIMEOUT: Duration = Duration::from_secs(20);

/// Where Steam should send its proof. The server only takes one that was made for the address it gave out.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Start {
    pub return_to: String,
    pub realm: String,
}

/// No `Debug`, so the key can't end up in a log.
#[derive(Deserialize)]
pub struct Joined {
    pub key: String,
    pub id: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Update<'a> {
    pub days: &'a BTreeMap<NaiveDate, Scores>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub license_key: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub device_fingerprint: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Which {
    All,
    Changing,
}

#[derive(Deserialize)]
struct Problem {
    error: String,
}

pub async fn start() -> AppResult<Start> {
    send(client()?.post(format!("{SERVER}/join/start"))).await
}

pub async fn join(proof: &HashMap<String, String>) -> AppResult<Joined> {
    let body = serde_json::json!({ "proof": proof });
    send(client()?.post(format!("{SERVER}/join")).json(&body)).await
}

pub async fn send_scores(key: &str, update: &Update<'_>) -> AppResult<()> {
    let request = client()?.post(format!("{SERVER}/scores"));
    send::<Value>(request.bearer_auth(key).json(update))
        .await
        .map(|_| ())
}

pub async fn leave(key: &str) -> AppResult<()> {
    let request = client()?.post(format!("{SERVER}/leave"));
    send::<Value>(request.bearer_auth(key)).await.map(|_| ())
}

/// Every board in one request, or only the ones that change during the day.
pub async fn boards(which: Which) -> AppResult<Boards> {
    let path = match which {
        Which::All => "boards",
        Which::Changing => "boards/now",
    };
    send(client()?.get(format!("{SERVER}/{path}"))).await
}

fn client() -> AppResult<Client> {
    Client::builder()
        .timeout(TIMEOUT)
        .build()
        .map_err(unavailable)
}

async fn send<T: DeserializeOwned>(request: RequestBuilder) -> AppResult<T> {
    let reply = request.send().await.map_err(unavailable)?;
    let status = reply.status();
    if status.is_success() {
        return reply.json().await.map_err(unavailable);
    }
    let code = reply.json::<Problem>().await.map(|problem| problem.error);
    Err(refusal(status, code.ok()))
}

fn refusal(status: StatusCode, code: Option<String>) -> AppError {
    match (status, code) {
        (_, Some(code)) if code == "removed" => AppError::LeaderboardRemoved,
        // Its own trouble or Steam's, or too much at once: nothing about this request, so it's worth trying again.
        (status, _) if status.is_server_error() || status == StatusCode::TOO_MANY_REQUESTS => {
            AppError::LeaderboardUnavailable(status.to_string())
        }
        (status, code) => {
            AppError::LeaderboardRefused(code.unwrap_or_else(|| status.as_u16().to_string()))
        }
    }
}

fn unavailable(e: reqwest::Error) -> AppError {
    AppError::LeaderboardUnavailable(e.without_url().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tells_a_refusal_from_trouble() {
        let code = |code: &str| Some(code.to_string());
        let removed = refusal(StatusCode::FORBIDDEN, code("removed"));
        assert!(matches!(removed, AppError::LeaderboardRemoved));
        for (status, code) in [
            (StatusCode::SERVICE_UNAVAILABLE, code("steam_unavailable")),
            (StatusCode::TOO_MANY_REQUESTS, code("too_many_requests")),
            (StatusCode::BAD_GATEWAY, None),
        ] {
            let problem = refusal(status, code);
            assert!(matches!(problem, AppError::LeaderboardUnavailable(_)));
        }
        let gone = refusal(StatusCode::UNAUTHORIZED, code("not_joined"));
        assert!(matches!(gone, AppError::LeaderboardRefused(code) if code == "not_joined"));
    }

    #[test]
    fn an_update_has_the_shape_the_server_reads() {
        let scores = Scores {
            cards: 2,
            ..Default::default()
        };
        let days = BTreeMap::from([("2026-12-29".parse().unwrap(), scores)]);
        let update = Update {
            days: &days,
            license_key: Some("key".into()),
            device_fingerprint: Some("device".into()),
        };
        let json = serde_json::to_value(&update).unwrap();
        assert_eq!(json["days"]["2026-12-29"]["cards"], 2);
        assert_eq!(json["licenseKey"], "key");
        assert_eq!(json["deviceFingerprint"], "device");
    }
}
