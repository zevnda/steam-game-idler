//! Lets plugins see, stop and start the app's own automation (`sgi.features`).
//!
//! Seeing and stopping happen here. **Starting is handed to the app's page**
//! (`usePluginFeatureStarts.ts`), because that's where what a user's plan includes is worked out: a
//! plugin's start goes through exactly the same checks as the user pressing the button. Never start
//! anything from here directly, or a plugin would be a way around them.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use serde::Deserialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};
use tokio::sync::oneshot;

use super::api::lock;
use super::{PluginError, PluginResult};
use crate::achievement_unlocker::commands as unlocker;
use crate::auto_idle::commands as auto_idle;
use crate::card_farming::commands as farming;
use crate::error::AppError;
use crate::games::commands::GamesAccount;
use crate::idling::claims::{IdleClaimsRegistry, OWNER_AUTO_IDLE};
use crate::idling::commands::stop_owner_idling;
use crate::steam_agent::AgentManager;

/// Card farming signs in to Steam's website first, which can be slow.
const START_PATIENCE: Duration = Duration::from_secs(60);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Feature {
    CardFarming,
    AchievementUnlocker,
    AutoIdle,
}

impl Feature {
    /// The same name the plugin used, for the app's page.
    pub fn name(self) -> &'static str {
        match self {
            Self::CardFarming => "cardFarming",
            Self::AchievementUnlocker => "achievementUnlocker",
            Self::AutoIdle => "autoIdle",
        }
    }
}

/// Starts the app's page hasn't answered yet.
#[derive(Default)]
pub struct FeatureStarts {
    next: AtomicU64,
    waiting: Mutex<HashMap<u64, oneshot::Sender<Option<String>>>>,
}

impl FeatureStarts {
    /// `ask` gets the id to pass to the page, which answers with [`Self::answer`].
    pub async fn request(&self, ask: impl FnOnce(u64)) -> PluginResult<()> {
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        let (sender, answer) = oneshot::channel();
        lock(&self.waiting).insert(id, sender);
        ask(id);
        let answer = tokio::time::timeout(START_PATIENCE, answer).await;
        lock(&self.waiting).remove(&id);
        match answer {
            Ok(Ok(None)) => Ok(()),
            Ok(Ok(Some(problem))) => Err(PluginError::NotStarted(problem)),
            _ => Err(PluginError::RequestFailed("it took too long".to_string())),
        }
    }

    pub fn answer(&self, id: u64, problem: Option<String>) {
        if let Some(waiting) = lock(&self.waiting).remove(&id) {
            let _ = waiting.send(problem);
        }
    }
}

/// What each feature is doing for this account.
pub async fn state(app: &AppHandle, account: &GamesAccount) -> PluginResult<Value> {
    let agents = || app.state::<AgentManager>();
    let (farming, unlocker, auto_idle, claims) = tokio::try_join!(
        farming::get_farming_state(agents(), app.state(), account.clone()),
        unlocker::get_achievement_unlocker_state(agents(), app.state(), account.clone()),
        auto_idle::get_auto_idle_running(app.clone(), agents(), app.state(), account.clone()),
        async {
            app.state::<IdleClaimsRegistry>()
                .claims_by_owner(&agents(), account)
                .await
        },
    )
    .map_err(failed)?;
    // Written out field by field: this is public, and the app's own types have to stay free to change.
    Ok(json!({
        "cardFarming": {
            "running": farming.is_farming,
            "startedAt": farming.started_at_ms,
            "cardsDropped": farming.cards_dropped,
            "games": farming.active.iter().map(|game| json!({
                "appId": game.app_id,
                "name": game.name,
                "dropsLeft": game.remaining,
            })).collect::<Vec<_>>(),
            "waiting": farming.queue.len(),
        },
        "achievementUnlocker": {
            "running": unlocker.is_running,
            "startedAt": unlocker.started_at_ms,
            "unlocked": unlocker.unlocked_this_session,
            "games": unlocker.active.iter().map(|game| json!({
                "appId": game.app_id,
                "name": game.name,
                "achievementsLeft": game.achievement_count,
            })).collect::<Vec<_>>(),
            "waiting": unlocker.queued.len(),
        },
        "autoIdle": {
            "running": auto_idle,
            "games": claims.get(OWNER_AUTO_IDLE).cloned().unwrap_or_default(),
        },
    }))
}

/// Does nothing if it isn't running.
pub async fn stop(app: &AppHandle, account: GamesAccount, feature: Feature) -> PluginResult<()> {
    let agents = app.state::<AgentManager>();
    match feature {
        Feature::CardFarming => farming::stop_farming(agents, app.state(), account).await,
        Feature::AchievementUnlocker => {
            unlocker::stop_achievement_unlocker(agents, app.state(), account).await
        }
        Feature::AutoIdle => stop_owner_idling(
            app.clone(),
            agents,
            app.state(),
            app.state(),
            app.state(),
            account,
            OWNER_AUTO_IDLE.to_string(),
        )
        .await
        .map(|_| ()),
    }
    .map_err(failed)
}

fn failed(e: AppError) -> PluginError {
    PluginError::RequestFailed(e.code())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn a_start_gets_its_own_answer() {
        let starts = FeatureStarts::default();
        let worked = starts.request(|id| {
            starts.answer(id + 1, Some("someone else's".to_string()));
            starts.answer(id, None);
        });
        assert!(worked.await.is_ok());
        let refused = starts.request(|id| starts.answer(id, Some("needs_pro".to_string())));
        assert_eq!(
            refused.await,
            Err(PluginError::NotStarted("needs_pro".to_string()))
        );
        assert!(lock(&starts.waiting).is_empty());
    }
}
