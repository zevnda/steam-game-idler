//! Starts SteamUtility again when it closes by itself (it crashed, or something else ended it) while an
//! account is signed in. A lost connection is something else: SteamUtility gets that back on its own.
//!
//! Without this the account looked signed in and idling, with its timers running, while nothing was.
//!
//! Every deliberate stop (`logout`, `respawn`, `kill_all`...) takes the process out of
//! `AgentManager::sessions` before ending it. So one that's still in there when it ends wasn't stopped by
//! us. That also makes it safe to sign out or install an update while this is waiting for its next try:
//! the ended process is gone from the list by then, and this gives up.
//!
//! The ended process stays in the list meanwhile. Requests to it fail with a code that
//! [`is_unavailable`](super::is_unavailable) knows, so automation waits, and its SteamID64 can still be
//! looked up.

use std::time::{Duration, Instant};

use crate::host::{AppHandle, Emitter, Manager};

use crate::error::AppResult;
use crate::idling::claims::IdleClaimsRegistry;
use crate::idling::IdlingManager;
use crate::plugins::host::PluginHost;

use super::manager::AgentManager;
use super::process::{spawn_session_lost, AGENT_EVENT};

/// How long to wait before each try. Steam limits sign-ins, so they get further apart quickly.
const DELAYS: [Duration; 6] = [
    Duration::from_secs(2),
    Duration::from_secs(10),
    Duration::from_secs(30),
    Duration::from_secs(2 * 60),
    Duration::from_secs(5 * 60),
    Duration::from_secs(10 * 60),
];

/// One that keeps closing right after it signed in continues down [`DELAYS`] instead of starting over,
/// until it has stayed open for this long.
const STABLE_AFTER: Duration = Duration::from_secs(30 * 60);

/// The tries an account's SteamUtility has used up lately.
#[derive(Debug, Clone, Copy)]
pub(super) struct Tries {
    used: usize,
    last: Instant,
}

/// Which try is next: the first again once it has been stable for a while.
fn next_try(tries: Option<Tries>, now: Instant) -> usize {
    tries
        .filter(|tries| now.duration_since(tries.last) < STABLE_AFTER)
        .map_or(0, |tries| tries.used)
}

/// Called when a process that was signed in has ended, whoever ended it.
pub(super) fn process_ended(app_handle: &AppHandle, key: String, instance: u64, steam_id: String) {
    let app_handle = app_handle.clone();
    crate::host::async_runtime::spawn(async move {
        recover(&app_handle, &key, instance, &steam_id).await;
    });
}

async fn recover(app_handle: &AppHandle, key: &str, mut instance: u64, steam_id: &str) {
    let manager = app_handle.state::<AgentManager>();
    if !manager.is_current(key, instance).await {
        return;
    }
    tracing::warn!(account = %key, "steam agent: SteamUtility closed by itself, starting it again");
    app_handle.state::<PluginHost>().account_dropped(key);

    loop {
        let attempt = {
            let mut recoveries = manager.recoveries.lock().await;
            let now = Instant::now();
            let attempt = next_try(recoveries.get(key).copied(), now);
            let tries = Tries {
                used: attempt + 1,
                last: now,
            };
            recoveries.insert(key.to_string(), tries);
            attempt
        };
        let Some(delay) = DELAYS.get(attempt) else {
            break;
        };
        tokio::time::sleep(*delay).await;

        match manager
            .restart_ended(app_handle, key, &mut instance, steam_id)
            .await
        {
            Ok(false) => return,
            Ok(true) => {
                match announce_again(app_handle, steam_id).await {
                    Ok(games) => {
                        tracing::info!(account = %key, games, "steam agent: SteamUtility is back, signed in and idling again");
                    }
                    Err(e) => {
                        tracing::warn!(account = %key, error = %e, "steam agent: SteamUtility is back, but its games couldn't be started again");
                    }
                }
                return;
            }
            Err(e) => {
                tracing::warn!(account = %key, attempt = attempt + 1, error = %e, "steam agent: couldn't start SteamUtility again");
            }
        }
    }

    if !manager.forget_ended(key, instance).await {
        return;
    }
    tracing::warn!(account = %key, "steam agent: gave up on starting SteamUtility again");
    app_handle.state::<PluginHost>().account_offline(key);
    spawn_session_lost(
        app_handle,
        key,
        Some(steam_id.to_string()),
        "SteamUtility kept closing",
    );
    // The same as when Steam refuses the session, so the app asks the user to sign in again.
    let _ = app_handle.emit(
        AGENT_EVENT,
        serde_json::json!({
            "account": key,
            "event": "session_rejected",
            "payload": { "result": "ProcessExited" },
        }),
    );
}

async fn announce_again(app_handle: &AppHandle, steam_id: &str) -> AppResult<usize> {
    app_handle
        .state::<IdleClaimsRegistry>()
        .announce_again(
            app_handle,
            app_handle.state::<AgentManager>(),
            app_handle.state::<IdlingManager>(),
            steam_id,
        )
        .await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tries(used: usize, ago: Duration) -> Option<Tries> {
        let last = Instant::now().checked_sub(ago).expect("a valid time");
        Some(Tries { used, last })
    }

    #[test]
    fn starts_with_the_first_try() {
        assert_eq!(next_try(None, Instant::now()), 0);
    }

    #[test]
    fn one_that_keeps_closing_runs_out_of_tries() {
        let recently = tries(DELAYS.len(), Duration::from_secs(60));
        assert_eq!(DELAYS.get(next_try(recently, Instant::now())), None);
    }

    #[test]
    fn starts_over_after_being_stable() {
        assert_eq!(next_try(tries(4, STABLE_AFTER), Instant::now()), 0);
    }

    #[test]
    fn waiting_for_the_longest_try_is_not_being_stable() {
        assert!(DELAYS
            .iter()
            .max()
            .is_some_and(|delay| *delay < STABLE_AFTER));
    }
}
