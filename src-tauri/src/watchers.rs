//! What the app's page does on a timer, for SGI Cloud, where there's no page: starting card farming when there are new
//! drops, claiming free games, and unlocking what was added to finished games. In the app that's `useAutoFarmCards.ts`,
//! `useFreeGamesWatcher.ts` and `usePerfectGamesWatcher.ts`, and those leave out an account that runs in the Cloud.
//!
//! Each one is an ordinary setting of the account, read again every time. Everybody in the Cloud has every PRO feature.

use std::collections::{HashMap, HashSet};
use std::sync::{Arc, LazyLock, Mutex};
use std::time::{Duration, Instant};

use tokio::time::{interval, MissedTickBehavior};

use crate::card_farming::{self, CardFarmingManager};
use crate::error::AppResult;
use crate::free_games::{self, FreeGameClaimOutcome};
use crate::games;
use crate::games::commands::{resolve_steam_id, GamesAccount};
use crate::host::{AppHandle, Manager};
use crate::perfect_games;
use crate::steam_agent::AgentManager;

const CARDS_EVERY: Duration = Duration::from_secs(15 * 60);
const FREE_GAMES_EVERY: Duration = Duration::from_secs(60 * 60);
const PERFECT_GAMES_EVERY: Duration = Duration::from_secs(30 * 60);

/// Steam sometimes lists a game as free that isn't, and then every claim fails.
const AFTER_FAILED_CLAIM: Duration = Duration::from_secs(24 * 60 * 60);
/// By account and game.
static FAILED_CLAIMS: LazyLock<Mutex<HashMap<(String, u32), Instant>>> =
    LazyLock::new(Mutex::default);

/// The accounts that are being looked after, by username.
#[derive(Clone, Default)]
pub struct Watchers(Arc<Mutex<HashSet<String>>>);

impl Watchers {
    /// Starts once for each account and goes on until the program ends. While it's signed out nothing happens.
    pub fn look_after(&self, app: &AppHandle, username: &str) {
        let username = AgentManager::key_for(username);
        if !self.0.lock().unwrap().insert(username.clone()) {
            return;
        }
        let account = GamesAccount::Agent { username };
        tokio::spawn(repeat(
            CARDS_EVERY,
            "card farming",
            app.clone(),
            account.clone(),
            farm_cards,
        ));
        tokio::spawn(repeat(
            FREE_GAMES_EVERY,
            "free games",
            app.clone(),
            account.clone(),
            claim_free_games,
        ));
        tokio::spawn(repeat(
            PERFECT_GAMES_EVERY,
            "finished games",
            app.clone(),
            account,
            check_perfect_games,
        ));
    }
}

async fn repeat<F, Fut>(
    every: Duration,
    what: &'static str,
    app: AppHandle,
    account: GamesAccount,
    work: F,
) where
    F: Fn(AppHandle, GamesAccount, String) -> Fut,
    Fut: std::future::Future<Output = AppResult<()>>,
{
    // Signing in and loading the library come first, and so does what was running before
    tokio::time::sleep(Duration::from_secs(60)).await;
    let mut timer = interval(every);
    timer.set_missed_tick_behavior(MissedTickBehavior::Delay);
    loop {
        timer.tick().await;
        let Ok(steam_id) = resolve_steam_id(&account, &app.state::<AgentManager>()).await else {
            continue;
        };
        if let Err(e) = work(app.clone(), account.clone(), steam_id.clone()).await {
            tracing::warn!(steam_id, what, error = %e, "watchers: didn't work, trying again later");
        }
    }
}

async fn farm_cards(app: AppHandle, account: GamesAccount, steam_id: String) -> AppResult<()> {
    use card_farming::commands::{get_farming_state, start_farming};

    let settings = card_farming::settings::get(&app, &steam_id).await?;
    if !settings.auto_farm_cards {
        return Ok(());
    }
    let (agents, farming) = (
        app.state::<AgentManager>(),
        app.state::<CardFarmingManager>(),
    );
    if get_farming_state(agents, farming, account.clone())
        .await?
        .is_farming
    {
        return Ok(());
    }
    start_farming(app.clone(), agents, farming, account, None, Some(true)).await?;
    tracing::info!(steam_id, "watchers: looking for cards to farm");
    Ok(())
}

async fn claim_free_games(
    app: AppHandle,
    account: GamesAccount,
    steam_id: String,
) -> AppResult<()> {
    if !free_games::settings::get(&app, &steam_id)
        .await?
        .auto_redeem
    {
        return Ok(());
    }
    let owned: HashSet<u32> = games::cache::read(&app, &steam_id)?
        .into_iter()
        .map(|game| game.app_id)
        .collect();
    let agents = app.state::<AgentManager>();
    let mut is_new = false;
    for game in free_games::commands::get_free_games().await? {
        let try_id = (steam_id.clone(), game.app_id);
        let failed_at = FAILED_CLAIMS.lock().unwrap().get(&try_id).copied();
        if owned.contains(&game.app_id)
            || failed_at.is_some_and(|at: Instant| at.elapsed() < AFTER_FAILED_CLAIM)
        {
            continue;
        }
        // Logs what happened by itself. One that fails is no reason to leave out the rest
        let claim = free_games::commands::claim_free_game(
            app.clone(),
            agents,
            account.clone(),
            game.app_id,
            Some(true),
        );
        match claim.await {
            Ok(FreeGameClaimOutcome::Granted) => is_new = true,
            Ok(FreeGameClaimOutcome::AlreadyOwned) => {}
            _ => {
                FAILED_CLAIMS.lock().unwrap().insert(try_id, Instant::now());
            }
        }
    }
    if is_new {
        games::commands::get_owned_games(app.clone(), agents, account, "en-US".into(), None)
            .await?;
    }
    Ok(())
}

async fn check_perfect_games(app: AppHandle, account: GamesAccount, _: String) -> AppResult<()> {
    let found = perfect_games::commands::check_perfect_games(
        app.clone(),
        app.state(),
        app.state(),
        app.state(),
        account,
    );
    found.await.map(|_| ())
}
