//! Agent-mode (SteamKit2/daemon-backed) sign-in integration - spawns `libs/SteamUtility.exe agent`
//! per account and speaks its newline-delimited JSON IPC protocol (see
//! `libs/SteamUtility/Daemon/DaemonHost.cs`).

pub mod commands;
pub(crate) mod ipc;
mod manager;
pub mod ownership_settings;
mod playing;
pub mod presence_settings;
mod process;
mod recovery;

pub use manager::AgentManager;
// For the sign-ins of `cloud::sign_in`, which aren't accounts of the app
#[cfg(feature = "desktop")]
pub(crate) use manager::{parse_login_response, LoginOutcome, QrChallenge};
pub use playing::{is_playing_blocked, wait_while_playing_blocked};
pub use process::PlayingSession;
#[cfg(feature = "desktop")]
pub(crate) use process::{AgentProcess, AGENT_EVENT};

/// Whether `code` means this account's agent session can't reach Steam at all right now: the
/// connection dropped (the daemon reconnects by itself), or its process closed. Every request fails
/// the same way, instantly, so an automation loop has to stop and wait rather than read each
/// failure as an answer about one game. Agent-mode counterpart of
/// `steam_utility_exe::is_steam_unavailable`.
pub(crate) fn is_unavailable(code: &str) -> bool {
    matches!(
        code,
        "not_logged_on"
            | "agent_session_not_found"
            | "agent_process_exited"
            // Writing to a process that already closed is reported as a spawn failure
            | "agent_process_spawn_failed"
    )
}

/// Whether `code` means Steam didn't answer one request in time. Also what a request already in
/// flight when the connection drops ends as, so it says nothing about the game it was for.
pub(crate) fn is_timeout(code: &str) -> bool {
    matches!(
        code,
        "agent_request_timeout" | "stats_request_timeout" | "steam_request_timeout"
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_lost_connection_is_not_an_answer_about_a_game() {
        assert!(is_unavailable("not_logged_on"));
        assert!(is_unavailable("agent_process_exited"));
        assert!(!is_unavailable("stats_request_timeout"));
        assert!(!is_unavailable("unsupported_game_coordinator"));
    }

    #[test]
    fn only_unanswered_requests_are_timeouts() {
        assert!(is_timeout("stats_request_timeout"));
        assert!(is_timeout("agent_request_timeout"));
        assert!(!is_timeout("not_logged_on"));
        assert!(!is_timeout("stats_request_failed"));
    }
}
