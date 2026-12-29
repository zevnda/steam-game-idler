//! Tells plugins when something they can see changes (`features-changed` and `idle-changed`), so they
//! don't have to keep asking, and what SGI does as it happens (`activity`).
//!
//! The first two come from the events the app's own page gets, and `activity` from what's counted in the history, so
//! none of the features know about plugins.

use std::collections::HashSet;
use std::sync::Mutex;
use std::time::Duration;

use serde::Deserialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Listener, Manager};

use super::api::lock;
use super::features;
use super::host::PluginHost;
use crate::achievement_unlocker::ACHIEVEMENT_UNLOCKER_STATE_EVENT;
use crate::card_farming::FARMING_STATE_EVENT;
use crate::games::commands::GamesAccount;
use crate::history::Counts;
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

/// SGI just did something for an account. `app_id` is `None` for something that isn't about one game.
pub fn did(app: &AppHandle, steam_id: &str, app_id: Option<u32>, counts: &Counts) {
    for (what, count) in things_done(counts) {
        tell_did(
            app,
            steam_id,
            &json!({ "type": what, "appId": app_id, "count": count }),
        );
    }
}

/// The same for achievements, which are known by name.
pub fn unlocked(app: &AppHandle, steam_id: &str, app_id: u32, achievement_ids: &[String]) {
    let activity = json!({
        "type": "achievements",
        "appId": app_id,
        "count": achievement_ids.len(),
        "achievementIds": achievement_ids,
    });
    tell_did(app, steam_id, &activity);
}

/// The names are public. The history's `auto` counts aren't here, because they're also in the ones that are, and
/// neither is idle time, which is counted every minute.
fn things_done(counts: &Counts) -> impl Iterator<Item = (&'static str, u64)> {
    [
        ("cards", counts.cards),
        ("freeGames", counts.free_games),
        ("badges", counts.badges),
        ("boosters", counts.boosters),
        ("gems", counts.gems),
        ("itemsListed", counts.items_listed),
        ("gamesRotated", counts.games_rotated),
    ]
    .into_iter()
    .filter(|(_, count)| *count > 0)
}

fn tell_did(app: &AppHandle, steam_id: &str, activity: &Value) {
    let host = app.state::<PluginHost>();
    // Accounts with Local Sign-in have no plugins.
    let Some(username) = host.username_of(steam_id) else {
        return;
    };
    for instance in host.instances_for(&username) {
        if instance.sees_features() {
            instance.tell("activity", activity.clone());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_thing_done_is_told_once() {
        let farmed = Counts {
            cards: 2,
            auto_cards: 2,
            ..Default::default()
        };
        assert_eq!(things_done(&farmed).collect::<Vec<_>>(), [("cards", 2)]);
        let idled = Counts {
            idle_secs: 60,
            ..Default::default()
        };
        assert_eq!(things_done(&idled).count(), 0);
    }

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
