//! The Steam sign-in an account gets for the Cloud. It's made on this computer, so the password never reaches the
//! server, and it's a second one next to SGI's own, so the user can end either without the other. SteamUtility doesn't
//! go online with it, see `AuthFlow.HandOverForCloud`. It stays in memory here until the server has it, and is never saved.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use base64::Engine;
use serde_json::Value;
use tauri::{AppHandle, Manager};

use crate::error::{AppError, AppResult};
use crate::steam_agent::ipc::{IpcRequest, IpcResponse};
use crate::steam_agent::{
    parse_login_response, AgentManager, AgentProcess, LoginOutcome, QrChallenge,
};

/// No username has a `-`, so these are never mistaken for an account of the app.
const KEY_PREFIX: &str = "cloud-";

/// No `Debug`, so it can't end up in a log.
pub struct SignIn {
    pub username: String,
    pub token_b64: String,
}

struct Attempt {
    process: Arc<AgentProcess>,
    done: Option<SignIn>,
}

/// Attempts by the key their events are sent under.
#[derive(Default)]
pub struct CloudSignIns(Mutex<HashMap<String, Attempt>>);

impl CloudSignIns {
    async fn begin(
        &self,
        app: &AppHandle,
        key: &str,
        request: impl FnOnce(String) -> IpcRequest,
    ) -> AppResult<IpcResponse> {
        self.cancel(key).await;
        let process = Arc::new(AgentProcess::spawn(app.clone(), key.to_string())?);
        let attempt = Attempt {
            process: process.clone(),
            done: None,
        };
        self.0.lock().unwrap().insert(key.to_string(), attempt);
        process.send_request(|id| request(id).for_cloud()).await
    }

    pub async fn begin_qr(&self, app: &AppHandle) -> AppResult<QrChallenge> {
        let key = format!("{KEY_PREFIX}qr-{:016x}", rand::random::<u64>());
        let started = async {
            let response = self.begin(app, &key, IpcRequest::begin_qr_login).await?;
            if !response.ok {
                let code = response.error.unwrap_or_else(|| "qr_login_failed".into());
                return Err(AppError::Agent(code));
            }
            let url = response
                .result
                .as_ref()
                .and_then(|r| r["challengeUrl"].as_str());
            url.map(str::to_string)
                .ok_or_else(|| AppError::Agent("qr_login_missing_challenge_url".into()))
        };
        match started.await {
            Ok(challenge_url) => Ok(QrChallenge {
                session_key: key,
                challenge_url,
            }),
            Err(e) => {
                tracing::warn!(error = %e, "cloud: the QR sign-in didn't start");
                self.cancel(&key).await;
                Err(e)
            }
        }
    }

    pub async fn with_password(
        &self,
        app: &AppHandle,
        username: &str,
        password: &str,
    ) -> AppResult<LoginOutcome> {
        let key = password_key(username);
        let password = base64::engine::general_purpose::STANDARD.encode(password);
        let user = username.to_string();
        let outcome = self
            .begin(app, &key, |id| IpcRequest::login(id, user, password, None))
            .await
            .and_then(parse_login_response);
        if let Err(e) = &outcome {
            tracing::warn!(error = %e, "cloud: signing in with the password failed");
            self.cancel(&key).await;
        }
        outcome
    }

    pub async fn submit_guard_code(&self, username: &str, code: String) -> AppResult<()> {
        let process = {
            let attempts = self.0.lock().unwrap();
            attempts
                .get(&password_key(username))
                .map(|attempt| attempt.process.clone())
        };
        let response = process
            .ok_or(AppError::SessionNotFound)?
            .send_request(|id| IpcRequest::submit_guard_code(id, code))
            .await?;
        if response.ok {
            return Ok(());
        }
        let code = response.error.unwrap_or_else(|| "guard_code_failed".into());
        Err(AppError::Agent(code))
    }

    /// Also forgets a finished one.
    pub async fn cancel(&self, key: &str) {
        let attempt = self.0.lock().unwrap().remove(key);
        if let Some(attempt) = attempt {
            attempt.process.kill().await;
        }
    }

    /// After its `login_failed`, whether or not a page is still there to cancel it. A newer attempt for the same account
    /// has the same key, so only the process it came from is ended.
    pub async fn discard_failed(&self, key: &str, instance: u64) {
        let is_same = {
            let attempts = self.0.lock().unwrap();
            attempts
                .get(key)
                .is_some_and(|attempt| attempt.process.instance() == instance)
        };
        if is_same {
            self.cancel(key).await;
        }
    }

    /// Hands out a finished sign-in, once. An attempt that isn't finished stays.
    pub fn take(&self, key: &str) -> Option<SignIn> {
        let mut attempts = self.0.lock().unwrap();
        let done = attempts.get_mut(key)?.done.take()?;
        attempts.remove(key);
        Some(done)
    }
}

/// What the page listens for, see `useAgentSignIn.ts`.
pub fn password_key(username: &str) -> String {
    format!("{KEY_PREFIX}{}", AgentManager::key_for(username))
}

/// SteamUtility has the sign-in. It isn't needed any more after this.
pub fn finished(app: &AppHandle, key: &str, username: Option<&Value>, token: Option<Value>) {
    let (Some(username), Some(Value::String(token_b64))) =
        (username.and_then(Value::as_str), token)
    else {
        tracing::warn!("cloud: a sign-in came without its account");
        return;
    };
    let process = {
        let sign_ins = app.state::<CloudSignIns>();
        let mut attempts = sign_ins.0.lock().unwrap();
        // Cancelled while it was finishing
        let Some(attempt) = attempts.get_mut(key) else {
            return;
        };
        attempt.done = Some(SignIn {
            username: username.to_string(),
            token_b64,
        });
        attempt.process.clone()
    };
    tracing::info!("cloud: signed in to Steam for the Cloud");
    // Not awaited: this is called by what reads that process' output
    tauri::async_runtime::spawn(async move { process.kill().await });
}

#[cfg(test)]
mod tests {
    use super::password_key;

    #[test]
    fn a_key_is_never_an_account_of_the_app() {
        assert_eq!(password_key(" Gogurt "), "cloud-gogurt");
    }
}
