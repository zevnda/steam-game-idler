//! The public leaderboard, for accounts whose user chose to join it.
//!
//! - **Joining** ([`join`]) proves to the server whose account it is, with "Sign in through Steam". Our server never sees
//!   anything that gives access to the account. It answers with a key for this computer, kept in the system's
//!   credential store.
//! - **Counting** is done by the history (`history::board`), from zero at that moment.
//! - **Sending** ([`sender`]) happens every few hours, and only for days that changed.
//!
//! Nothing is sent for an account that hasn't joined. Steam Sign-in only, because joining needs a Steam session.

mod client;
pub mod commands;
pub mod join;
pub mod sender;

use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Instant;

use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Emitter};

/// An account joined or left, which can also happen on another computer or by the server.
pub const LEADERBOARD_CHANGED_EVENT: &str = "leaderboard-changed";

/// The boards as the server gives them, by name.
type Boards = HashMap<String, Value>;

#[derive(Default)]
pub struct Leaderboard {
    /// The boards by name, and when they were asked for.
    boards: Mutex<Option<(Instant, Boards)>>,
    /// Sent along with the scores, so the server can ask which PRO look the account gets. Only the frontend has it.
    license_key: Mutex<Option<String>>,
    /// When an account's scores were last sent, by SteamID64.
    sent: Mutex<HashMap<String, Instant>>,
}

/// None of these leave their data half-changed.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Changed<'a> {
    steam_id: &'a str,
}

fn emit_changed(app: &AppHandle, steam_id: &str) {
    if let Err(e) = app.emit(LEADERBOARD_CHANGED_EVENT, Changed { steam_id }) {
        tracing::warn!(steam_id, error = %e, "leaderboard: couldn't tell the interface about a change");
    }
}
