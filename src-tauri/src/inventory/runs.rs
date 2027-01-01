//! What crafting badges, turning items into gems, and making or opening booster packs have in common: they
//! work through a list one request at a time, can be stopped in between, and have to back off when Steam
//! asks for it.

use std::collections::HashMap;
use std::future::Future;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;

use crate::host::{AppHandle, Emitter};
use serde::Serialize;

use crate::error::AppResult;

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

/// How one of a run's requests ended.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    tag = "status"
)]
pub enum Outcome<Done> {
    Done(Done),
    Failed { message: String },
    RateLimited,
    Cancelled,
}

impl<Done> Outcome<Done> {
    pub fn failed(message: impl ToString) -> Self {
        Self::Failed {
            message: message.to_string(),
        }
    }
}

/// Works through `requests` with `send`. After a rate limit or a stop, the rest is reported as such
/// without being sent.
pub(super) async fn work_through<Request: Clone, Done: Clone + PartialEq, Sending>(
    requests: Vec<Request>,
    run: &Run<'_>,
    delay: Duration,
    send: impl Fn(Request) -> Sending,
    on_progress: impl Fn(usize),
) -> AppResult<Vec<(Request, Outcome<Done>)>>
where
    Sending: Future<Output = AppResult<Outcome<Done>>>,
{
    let mut results = Vec::with_capacity(requests.len());
    let mut ended: Option<Outcome<Done>> = None;
    for (index, request) in requests.into_iter().enumerate() {
        if ended.is_none() && index > 0 {
            tokio::time::sleep(delay).await;
        }
        if ended.is_none() && run.is_stopped() {
            ended = Some(Outcome::Cancelled);
        }
        let outcome = match &ended {
            Some(outcome) => outcome.clone(),
            None => match send(request.clone()).await {
                Ok(outcome) => outcome,
                // What was already done can't be undone, so that has to be told rather than lost in an
                // error.
                Err(e) if results.is_empty() => return Err(e),
                Err(e) => {
                    let failed = Outcome::failed(e);
                    ended = Some(failed.clone());
                    failed
                }
            },
        };
        if outcome == Outcome::RateLimited {
            ended = Some(Outcome::RateLimited);
        }
        results.push((request, outcome));
        on_progress(index + 1);
    }
    Ok(results)
}

#[cfg(test)]
mod tests {
    use std::cell::RefCell;
    use std::future::ready;

    use crate::error::AppError;

    use super::*;

    /// Runs three requests with these replies, and returns the outcomes with how many were really sent.
    async fn run_with(replies: Vec<AppResult<Outcome<()>>>) -> (Vec<Outcome<()>>, usize) {
        let runs = Runs::default();
        let run = runs.start("1").unwrap();
        let sent = RefCell::new(0);
        let replies = RefCell::new(replies.into_iter());
        let send = |_| {
            *sent.borrow_mut() += 1;
            ready(replies.borrow_mut().next().expect("no more requests"))
        };
        let results = work_through(vec![1, 2, 3], &run, Duration::ZERO, send, |_| {})
            .await
            .unwrap();
        let sent = *sent.borrow();
        (
            results.into_iter().map(|(_, outcome)| outcome).collect(),
            sent,
        )
    }

    #[tokio::test]
    async fn one_refusal_doesnt_end_the_run() {
        let (done, failed) = (Outcome::Done(()), Outcome::failed("No"));
        let replies = [done.clone(), failed, done];
        let (outcomes, sent) = run_with(replies.iter().cloned().map(Ok).collect()).await;
        assert_eq!(outcomes, replies);
        assert_eq!(sent, 3);
    }

    #[tokio::test]
    async fn a_rate_limit_ends_the_run() {
        let replies = vec![Ok(Outcome::Done(())), Ok(Outcome::RateLimited)];
        let (outcomes, sent) = run_with(replies).await;
        assert_eq!(
            outcomes,
            [
                Outcome::Done(()),
                Outcome::RateLimited,
                Outcome::RateLimited
            ]
        );
        assert_eq!(sent, 2);
    }

    #[tokio::test]
    async fn signing_out_halfway_keeps_what_was_done() {
        let error = AppError::SteamCommunitySessionExpired("1".to_string());
        let (outcomes, sent) = run_with(vec![Ok(Outcome::Done(())), Err(error)]).await;
        assert_eq!(outcomes[0], Outcome::Done(()));
        assert!(matches!(outcomes[2], Outcome::Failed { .. }));
        assert_eq!(sent, 2);
    }

    #[tokio::test]
    async fn stopping_leaves_the_rest_alone() {
        let runs = Runs::default();
        let run = runs.start("1").unwrap();
        let send = |_| {
            runs.stop("1");
            ready(Ok(Outcome::Done(())))
        };
        let results = work_through(vec![1, 2, 3], &run, Duration::ZERO, send, |_| {})
            .await
            .unwrap();
        let cancelled = results.iter().filter(|(_, o)| *o == Outcome::Cancelled);
        assert_eq!(cancelled.count(), 2);
    }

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
