//! Requests to the Cloud server that aren't about a running Cloud.

use std::time::Duration;

use reqwest::{Client, RequestBuilder};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};

use crate::error::{AppError, AppResult};
use crate::leaderboard::join::{self, Start};
use crate::steam_agent::{is_timeout, AgentManager};
use crate::steam_community::session;

const SERVER: &str = "https://cloud-api.steamgameidler.com/v1";
const TIMEOUT: Duration = Duration::from_secs(20);

/// Where the account is with the beta. `status` is `new`, `waiting`, `accepted`, `missed` or `declined`.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Membership {
    pub status: String,
    pub start_by: Option<i64>,
}

/// What the account proves itself with from now on. No `Debug`, so it can't end up in a log.
#[derive(Deserialize)]
struct Joined {
    key: String,
}

#[derive(Deserialize)]
struct Problem {
    error: String,
}

/// Shows the server whose account this is, through Steam, and gets a key for it.
pub async fn join(agents: &AgentManager, username: &str, steam_id: &str) -> AppResult<String> {
    let cookies = match session::derive_from_agent_session(agents, username).await {
        // Steam now and then leaves one request unanswered, and the next one works
        Err(e) if is_timeout(&e.code()) => {
            tracing::info!("cloud: Steam didn't answer in time, asking again");
            session::derive_from_agent_session(agents, username).await?
        }
        cookies => cookies?,
    };
    let start: Start = send(client()?.post(format!("{SERVER}/join/start"))).await?;
    let proof = join::proof(&cookies, steam_id, &start)
        .await
        .map_err(|e| AppError::Cloud(e.to_string()))?;
    let name = sysinfo::System::host_name().unwrap_or_default();
    let body = json!({ "proof": proof, "name": name });
    let joined: Joined = send(client()?.post(format!("{SERVER}/join")).json(&body)).await?;
    Ok(joined.key)
}

pub async fn membership(key: &str) -> AppResult<Membership> {
    send(client()?.get(format!("{SERVER}/me")).bearer_auth(key)).await
}

pub async fn apply(
    key: &str,
    answers: &Map<String, Value>,
    email: Option<&str>,
    plan: Option<&str>,
) -> AppResult<Membership> {
    // The server takes one application per `device`
    let about = json!({
        "plan": plan,
        "os": std::env::consts::OS,
        "version": env!("CARGO_PKG_VERSION"),
        "device": crate::subscription::get_device_fingerprint().ok(),
    });
    let body = json!({ "answers": answers, "email": email, "about": about });
    let request = client()?.post(format!("{SERVER}/apply")).bearer_auth(key);
    send(request.json(&body)).await
}

fn client() -> AppResult<Client> {
    Client::builder()
        .timeout(TIMEOUT)
        .https_only(true)
        .build()
        .map_err(unavailable)
}

async fn send<T: DeserializeOwned>(request: RequestBuilder) -> AppResult<T> {
    let reply = request.send().await.map_err(unavailable)?;
    if reply.status().is_success() {
        return reply.json().await.map_err(unavailable);
    }
    let status = reply.status();
    let code = reply.json::<Problem>().await.map(|problem| problem.error);
    Err(AppError::CloudRefused(
        code.unwrap_or_else(|_| status.as_u16().to_string()),
    ))
}

fn unavailable(e: reqwest::Error) -> AppError {
    AppError::Cloud(e.without_url().to_string())
}
