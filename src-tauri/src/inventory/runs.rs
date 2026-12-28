//! What badge crafting and turning items into gems have in common: they work through a list of items one
//! request at a time, can be stopped in between, and have to back off when Steam asks for it.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;

use tauri::{AppHandle, Emitter};

/// Retries for a rate-limited (429) or server-error (5xx) response, waiting 5s, 10s, 20s.
const MAX_RETRIES: u32 = 3;
const RETRY_BASE_DELAY_MS: u64 = 5_000;

/// The runs going on right now, keyed by SteamID64. Two at once for an account would both count on the
/// same items.
#[derive(Default)]
pub(super) struct Runs(Mutex<HashMap<String, Arc<AtomicBool>>>);

impl Runs {
    /// `None` if one is already going. The run ends when what's returned is dropped, however that happens.
    pub fn start(&self, steam_id: &str) -> Option<Run<'_>> {
        let mut runs = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if runs.contains_key(steam_id) {
            return None;
        }
        let stop = Arc::new(AtomicBool::new(false));
        runs.insert(steam_id.to_string(), stop.clone());
        Some(Run {
            runs: self,
            steam_id: steam_id.to_string(),
            stop,
        })
    }

    /// Whether there was one to stop. It finishes the item it's on first.
    pub fn stop(&self, steam_id: &str) -> bool {
        let runs = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        let run = runs.get(steam_id);
        if let Some(stop) = run {
            stop.store(true, Ordering::Relaxed);
        }
        run.is_some()
    }
}

pub(super) struct Run<'a> {
    runs: &'a Runs,
    steam_id: String,
    stop: Arc<AtomicBool>,
}

impl Run<'_> {
    pub fn is_stopped(&self) -> bool {
        self.stop.load(Ordering::Relaxed)
    }
}

impl Drop for Run<'_> {
    fn drop(&mut self) {
        let mut runs = self.runs.0.lock().unwrap_or_else(PoisonError::into_inner);
        runs.remove(&self.steam_id);
    }
}

pub(super) fn emit_progress(
    app_handle: &AppHandle,
    event: &str,
    steam_id: &str,
    done: usize,
    total: usize,
) {
    let _ = app_handle.emit(
        event,
        serde_json::json!({ "steamId": steam_id, "done": done, "total": total }),
    );
}

pub(super) enum Sent {
    Response(reqwest::Response),
    /// Still, after every retry.
    RateLimited,
    Failed(String),
}

/// Whether to send a request again that got no answer at all. It may have reached Steam, so only for one
/// that does no harm, and still gives the right result, the second time.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum NoAnswer {
    Retry,
    GiveUp,
}

/// Sends what `request` builds, waiting longer each time Steam is busy or limiting requests. `what` is for
/// the log.
pub(super) async fn send_with_retry(
    what: &str,
    no_answer: NoAnswer,
    request: impl Fn() -> reqwest::RequestBuilder,
) -> Sent {
    let mut retry = 0;
    loop {
        let result = request().send().await;
        let is_retryable = match &result {
            Err(_) => no_answer == NoAnswer::Retry,
            Ok(response) => {
                response.status().as_u16() == 429 || response.status().is_server_error()
            }
        };
        if !is_retryable || retry >= MAX_RETRIES {
            return match result {
                Ok(response) if response.status().as_u16() == 429 => Sent::RateLimited,
                Ok(response) if response.status().is_server_error() => {
                    Sent::Failed(format!("HTTP {}", response.status()))
                }
                Ok(response) => Sent::Response(response),
                Err(e) => Sent::Failed(e.to_string()),
            };
        }
        let wait = Duration::from_millis(RETRY_BASE_DELAY_MS * (1 << retry));
        retry += 1;
        tracing::warn!(
            retry,
            wait_secs = wait.as_secs(),
            "{what}: rate limited or failed, retrying"
        );
        tokio::time::sleep(wait).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn one_run_per_account_at_a_time() {
        let runs = Runs::default();
        let first = runs.start("1").unwrap();
        assert!(runs.start("1").is_none());
        assert!(runs.start("2").is_some());
        drop(first);
        assert!(runs.start("1").is_some());
    }

    #[test]
    fn stopping_only_reaches_the_accounts_own_run() {
        let runs = Runs::default();
        let (one, two) = (runs.start("1").unwrap(), runs.start("2").unwrap());
        assert!(runs.stop("1"));
        assert!(!runs.stop("3"));
        assert!(one.is_stopped());
        assert!(!two.is_stopped());
    }
}
