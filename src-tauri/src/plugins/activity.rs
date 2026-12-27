//! Tells plugins when something they can see changes (`features-changed` and `idle-changed`), so they
//! don't have to keep asking.
//!
//! This listens to the events the app's own page gets, so none of the features know about plugins.

use std::collections::HashSet;
use std::sync::Mutex;
use std::time::Duration;

use serde::Deserialize;
use tauri::{AppHandle, Listener, Manager};

use super::api::lock;
use super::features;
use super::host::PluginHost;
use crate::achievement_unlocker::ACHIEVEMENT_UNLOCKER_STATE_EVENT;
use crate::card_farming::FARMING_STATE_EVENT;
use crate::games::commands::GamesAccount;
use crate::idling::IDLE_STATE_EVENT;

/// Changes come in bursts: starting card farming alone is several of them.
const SETTLE: Duration = Duration::from_millis(500);

#[derive(Default)]
pub struct Activity {
    /// Accounts whose plugins are about to be told.
    waiting: Mutex<HashSet<String>>,
    /// Held while telling, so an older state can't arrive after a newer one.
    telling: tokio::sync::Mutex<()>,
}

/// Whose event it is. Idling events name the account, the others its SteamID. Local sign-in's idling
/// events have neither, and it has no plugins.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Subject {
    account: Option<String>,
    steam_id: Option<String>,
}

pub fn watch(app: &AppHandle) {
    for event in [
        FARMING_STATE_EVENT,
        ACHIEVEMENT_UNLOCKER_STATE_EVENT,
        IDLE_STATE_EVENT,
    ] {
        let handle = app.clone();
        app.listen(event, move |event| {
            let Ok(subject) = serde_json::from_str::<Subject>(event.payload()) else {
                return;
            };
            let username = subject
                .account
                .or_else(|| handle.state::<PluginHost>().username_of(&subject.steam_id?));
            if let Some(username) = username {
                changed(&handle, &username);
            }
        });
    }
}

/// Something may have changed for this account. Each of its plugins only hears about it if what that
/// plugin can see is different from what it was last told.
pub fn changed(app: &AppHandle, username: &str) {
    if app.state::<PluginHost>().instances_for(username).is_empty()
        || !lock(&app.state::<Activity>().waiting).insert(username.to_string())
    {
        return;
    }
    let (app, username) = (app.clone(), username.to_string());
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(SETTLE).await;
        let activity = app.state::<Activity>();
        let _telling = activity.telling.lock().await;
        // Before reading anything, so a change from here on is told separately.
        lock(&activity.waiting).remove(&username);
        tell(&app, &username).await;
    });
}

async fn tell(app: &AppHandle, username: &str) {
    let instances = app.state::<PluginHost>().instances_for(username);
    let account = GamesAccount::Agent {
        username: username.to_string(),
    };
    if instances.iter().any(|instance| instance.sees_features()) {
        match features::state(app, &account).await {
            Ok(state) => {
                for instance in instances.iter().filter(|instance| instance.sees_features()) {
                    instance.tell_if_new("features-changed", &state);
                }
            }
            // The account signed out in the meantime, most likely.
            Err(e) => {
                tracing::debug!(account = username, error = %e, "plugins: couldn't read what the features are doing")
            }
        }
    }
    for instance in instances {
        if let Ok(state) = instance.idle_get().await {
            instance.tell_if_new("idle-changed", &state);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_event_says_whose_it_is() {
        let read = |payload| serde_json::from_str::<Subject>(payload).unwrap();
        let farming = read(r#"{"steamId":"76561198000000000","state":{"isFarming":true}}"#);
        assert_eq!(farming.steam_id.as_deref(), Some("76561198000000000"));
        let idling = read(r#"{"account":"someone","appIds":[440],"familyLockedAppIds":[]}"#);
        assert_eq!(idling.account.as_deref(), Some("someone"));
        let local = read(r#"{"appIds":[440]}"#);
        assert!(local.account.is_none() && local.steam_id.is_none());
    }
}
