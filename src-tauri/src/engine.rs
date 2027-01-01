//! Runs the automation without the app: what `lib.rs` sets up for the window, for a program that has none.
//! The commands are the ones the app's page calls, by the same names and with the same arguments, so whatever
//! controls it can speak to both in the same way.

use std::path::PathBuf;

use serde::de::DeserializeOwned;
use serde_json::{json, Value};

use crate::error::AppError;
use crate::host::{AppHandle, Manager};
use crate::plugins::host::PluginHost;
use crate::plugins::manifest::ProTier;
use crate::watchers::Watchers;
use crate::{
    achievement_unlocker, achievements, auto_idle, card_farming, credential_store, free_games,
    games, hidden_games, history, idling, max_playtime, perfect_games, settings, setup,
    steam_agent,
};

/// The code the page would get, such as `game_not_owned`.
pub type CallResult = Result<Value, String>;

#[derive(Clone)]
pub struct Engine(AppHandle, Watchers);

impl Engine {
    /// Has to be called on a Tokio runtime. `data_dir` holds the settings, lists and history, `on_event` gets
    /// what the page would `listen` to.
    pub fn start(
        data_dir: PathBuf,
        on_event: impl Fn(&str, Value) + Send + Sync + 'static,
    ) -> Self {
        let app = AppHandle::new(data_dir, on_event);
        setup::time_zone::restore(&app);
        app.manage(steam_agent::AgentManager::new());
        app.manage(idling::IdlingManager::new());
        app.manage(idling::claims::IdleClaimsRegistry::new());
        app.manage(idling::auto_stop::IdleAutoStopRegistry::new());
        app.manage(auto_idle::rotation::AutoIdleRuntime::new());
        app.manage(card_farming::CardFarmingManager::new());
        app.manage(achievement_unlocker::AchievementUnlockerManager::new());
        app.manage(achievements::library_run::LibraryRunRegistry::new());
        app.manage(history::History::default());
        app.manage(PluginHost::default());
        app.state::<PluginHost>()
            .set_tier(&app, Some(ProTier::Gamer));
        tokio::spawn(max_playtime::enforcement::run(app.clone()));
        tokio::spawn(history::watch(app.clone()));
        Self(app, Watchers::default())
    }

    /// Signs an account in with what an earlier sign-in with Steam left behind (`token_b64`, the way SteamUtility
    /// hands it over). It's only kept in memory. `false` means that Steam doesn't accept it any more.
    pub async fn sign_in(&self, username: &str, token_b64: &str) -> Result<bool, String> {
        let app = &self.0;
        self.1.look_after(app, username);
        let key = steam_agent::AgentManager::key_for(username);
        settings::record_agent_account(app, username)?;
        credential_store::save_refresh_token(&key, token_b64).map_err(|e| e.code())?;
        steam_agent::commands::agent_login_with_token(app.clone(), app.state(), username.into())
            .await
            .map_err(|e| e.code())
    }

    /// Signs every account out of Steam and writes what's still only in memory. Call it before the program ends.
    pub async fn stop(&self) {
        self.0.state::<steam_agent::AgentManager>().kill_all().await;
        history::flush(&self.0);
    }

    /// Runs one of the commands below. `args` are named the way the page names them (`appId`).
    pub async fn call(&self, command: &str, args: Value) -> CallResult {
        // Local Sign-in needs a Steam client on this computer
        if args
            .pointer("/account/mode")
            .is_some_and(|mode| mode != "agent")
        {
            return Err("not_available".to_string());
        }
        run(&self.0, command, &args).await
    }
}

/// Takes `app_id` out of `{"appId": 480}`. A missing one is `null`, which is `None` for an `Option`.
fn argument<T: DeserializeOwned>(args: &Value, name: &str) -> Result<T, String> {
    let mut parts = name.split('_');
    let mut key = parts.next().unwrap_or_default().to_string();
    for part in parts {
        let (first, rest) = part.split_at(1);
        key.push_str(&first.to_uppercase());
        key.push_str(rest);
    }
    serde_json::from_value(args.get(&key).cloned().unwrap_or(Value::Null))
        .map_err(|_| format!("invalid_argument:{key}"))
}

macro_rules! given {
    ($app:ident, $args:ident, app) => {
        $app.clone()
    };
    ($app:ident, $args:ident, state) => {
        $app.state()
    };
    ($app:ident, $args:ident, $name:ident) => {
        argument($args, stringify!($name))?
    };
}

/// Each line is a command with what it takes: the `app`, a shared `state`, or an argument by name.
macro_rules! commands {
    ($($module:ident :: $command:ident ( $($given:ident),* );)*) => {
        pub const COMMANDS: &[&str] = &[$(stringify!($command)),*];

        async fn run(app: &AppHandle, command: &str, args: &Value) -> CallResult {
            match command {
                $(stringify!($command) => {
                    let result = $module::commands::$command($(given!(app, args, $given)),*);
                    // Boxed, or this function's future has room for every command at once
                    let result = Box::pin(result).await.map_err(|e: AppError| e.code())?;
                    Ok(json!(result))
                })*
                _ => Err("unknown_command".to_string()),
            }
        }
    };
}

commands! {
    steam_agent::agent_logout(state, state, state, state, username);
    steam_agent::get_agent_playing_sessions(state);
    steam_agent::agent_get_presence_settings(app, state, username);
    steam_agent::agent_set_presence_settings(app, state, username, settings);
    steam_agent::agent_other_side_stopped(state, username);
    steam_agent::agent_end_sign_in(state, username);
    steam_agent::agent_get_ownership_settings(app, state, username);
    steam_agent::agent_set_ownership_settings(app, state, username, settings);

    setup::export_setup(app, state, account);
    setup::get_setup_mark(app, state, account);
    setup::import_setup(app, state, account, setup, time_zone);

    games::resolve_account_steam_id(state, account);
    games::get_owned_games(app, state, account, locale, refresh_achievement_progress);
    games::get_library(app, state, account);
    games::get_game_art(app, app_ids);
    hidden_games::get_hidden_games(app, state, account);
    hidden_games::hide_game(app, state, account, game);
    hidden_games::unhide_game(app, state, account, app_id);
    hidden_games::unhide_all_games(app, state, account);

    idling::get_idle_state(state, state, account);
    idling::get_family_locked_games(state, account);
    idling::toggle_manual_idle(app, state, state, state, state, state, state, account, app_id, name);
    idling::stop_all_idling(app, state, state, state, state, state, account);
    idling::get_idle_claims(state, state, account);
    idling::get_idle_start_times(state, state, account);
    idling::stop_owner_idling(app, state, state, state, state, account, owner);
    idling::get_idling_global_max_idle_time(app, state, account);
    idling::set_idling_global_max_idle_time(app, state, account, minutes);
    idling::get_idling_max_idle_time(app, state, account, app_id);
    idling::set_idling_max_idle_time(app, state, account, app_id, max_idle_time);
    idling::get_idling_customized_app_ids(app, state, account);
    max_playtime::get_global_max_playtime(app, state, account);
    max_playtime::set_global_max_playtime(app, state, account, minutes);
    max_playtime::get_max_playtime(app, state, account, app_id);
    max_playtime::set_max_playtime(app, state, account, app_id, max_playtime);
    max_playtime::get_max_playtime_customized_app_ids(app, state, account);

    card_farming::get_games_with_drops(app, state, account, manual_cookies);
    card_farming::start_farming(app, state, state, account, manual_cookies, automatic);
    card_farming::stop_farming(state, state, account);
    card_farming::get_farming_state(state, state, account);
    card_farming::get_card_farming_settings(app, state, account);
    card_farming::set_card_farming_settings(app, state, account, settings);
    card_farming::get_card_farming_whitelist(app, state, account);
    card_farming::add_to_card_farming_whitelist(app, state, account, game);
    card_farming::remove_from_card_farming_whitelist(app, state, account, app_id);
    card_farming::clear_card_farming_whitelist(app, state, account);
    card_farming::get_card_farming_blacklist(app, state, account);
    card_farming::add_to_card_farming_blacklist(app, state, account, game);
    card_farming::remove_from_card_farming_blacklist(app, state, account, app_id);
    card_farming::clear_card_farming_blacklist(app, state, account);

    achievement_unlocker::get_achievement_unlocker_queue(app, state, account);
    achievement_unlocker::add_to_achievement_unlocker_queue(app, state, account, game);
    achievement_unlocker::remove_from_achievement_unlocker_queue(app, state, account, app_id);
    achievement_unlocker::set_achievement_unlocker_queue_order(app, state, account, queue);
    achievement_unlocker::get_achievement_unlocker_settings(app, state, account);
    achievement_unlocker::set_achievement_unlocker_settings(app, state, account, settings);
    achievement_unlocker::get_achievement_unlocker_max_unlocks(app, state, account, app_id);
    achievement_unlocker::set_achievement_unlocker_max_unlocks(app, state, account, app_id, max_unlocks);
    achievement_unlocker::get_achievement_unlocker_customized_app_ids(app, state, account);
    achievement_unlocker::get_achievement_order(app, state, account, app_id);
    achievement_unlocker::save_achievement_order(app, state, account, app_id, order);
    achievement_unlocker::start_achievement_unlocker(app, state, state, state, account, max_concurrent_games, is_resuming);
    achievement_unlocker::update_achievement_unlocker_concurrency(state, state, account, max_concurrent_games);
    achievement_unlocker::stop_achievement_unlocker(state, state, account);
    achievement_unlocker::get_achievement_unlocker_state(state, state, account);
    achievements::get_achievement_data(state, account, app_id, locale);
    achievements::set_achievement(app, state, account, app_id, achievement_id, unlock);
    achievements::set_achievements(app, state, account, app_id, changes);
    achievements::get_achievement_history(app, state, account, app_id);
    achievements::undo_achievement_changes(app, state, account, run_id, achievement_ids);
    perfect_games::get_perfect_games(app, state, account);
    perfect_games::check_perfect_games(app, state, state, state, account);

    auto_idle::get_auto_idle_list(app, state, account);
    auto_idle::add_to_auto_idle_list(app, state, account, game);
    auto_idle::add_many_to_auto_idle_list(app, state, account, games);
    auto_idle::remove_from_auto_idle_list(app, state, account, app_id);
    auto_idle::set_auto_idle_list_order(app, state, account, games);
    auto_idle::set_auto_idle_enabled(app, state, account, app_id, enabled);
    auto_idle::set_auto_idle_pinned(app, state, account, app_id, pinned);
    auto_idle::start_auto_idle_games(app, state, account);
    auto_idle::get_auto_idle_running(app, state, state, account);
    auto_idle::get_auto_idle_settings(app, state, account);
    auto_idle::set_auto_idle_settings(app, state, state, account, settings);

    free_games::get_free_games();
    free_games::claim_free_game(app, state, account, app_id, automatic);
    free_games::get_free_games_settings(app, state, account);
    free_games::set_free_games_settings(app, state, account, settings);

    history::collect_history(app, state, account);
    history::confirm_history(app, state, account, id);
    history::get_history_today(app, state, account);
    history::get_history_totals(app, state, account);
    history::get_history_detail(app, state, state, account, year, month);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn engine(name: &str) -> Engine {
        let dir = std::env::temp_dir().join(format!("sgi-engine-{name}-{}", std::process::id()));
        Engine::start(dir, |_, _| {})
    }

    #[test]
    fn arguments_have_the_names_the_page_uses() {
        let args = json!({ "appId": 480, "maxConcurrentGames": 3 });
        assert_eq!(argument::<u32>(&args, "app_id"), Ok(480));
        assert_eq!(argument::<u32>(&args, "max_concurrent_games"), Ok(3));
        assert_eq!(argument::<Option<u32>>(&args, "max_unlocks"), Ok(None));
        assert_eq!(
            argument::<u32>(&args, "max_unlocks"),
            Err("invalid_argument:maxUnlocks".to_string())
        );
    }

    #[tokio::test]
    async fn an_account_has_to_be_signed_in() {
        let args = json!({ "account": { "mode": "agent", "username": "nobody" } });
        let answer = engine("signed-out").call("get_idle_claims", args).await;
        assert_eq!(answer, Err("agent_session_not_found".to_string()));
    }

    #[tokio::test]
    async fn local_sign_in_and_unknown_commands_are_refused() {
        let engine = engine("refused");
        let args = json!({ "account": { "mode": "local", "steamId": "1" } });
        let answer = engine.call("get_idle_state", args).await;
        assert_eq!(answer, Err("not_available".to_string()));
        let answer = engine.call("quit_app", json!({})).await;
        assert_eq!(answer, Err("unknown_command".to_string()));
    }
}
