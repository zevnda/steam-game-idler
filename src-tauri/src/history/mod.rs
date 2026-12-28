//! What SGI did for each account - hours idled, cards dropped, achievements unlocked, free games
//! claimed and so on - added up on this device.
//!
//! Two levels of detail:
//! - **Monthly totals**, for everyone.
//! - **Per day and per game**, only while the user has the Gamer plan (see [`History::add`]). It's never
//!   written for anyone else, so there's nothing to find in the files. A plan that ends keeps the detail
//!   it already has.
//!
//! Today's totals are kept for everyone too, for the accounts overview, and start over every day.
//!
//! It also remembers which achievements SGI changed, so that can be undone: see [`achievements`].
//!
//! The files are kept in `platform::history_dir`, beside the cache folder rather than in it, so clearing
//! the app's data doesn't take a year of history with it. Nothing here leaves the device.
//!
//! **Counts wait in memory and are added to the files every few minutes** ([`FLUSH_EVERY`]), when
//! SteamUtility is shut down for an update, and when the app closes. A write that fails keeps its counts
//! for the next one, so a locked or full disk only delays them.

mod achievements;
pub mod commands;
mod stats;
mod store;

use std::collections::{BTreeMap, HashMap};
use std::path::Path;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::error::{AppError, AppResult};
use crate::games::commands::{resolve_steam_id, GamesAccount};
use crate::idling::claims::IdleClaimsRegistry;
use crate::idling::IdlingManager;
use crate::platform;
use crate::plugins::host::PluginHost;
use crate::plugins::manifest::ProTier;
use crate::steam_agent::AgentManager;

pub use achievements::{Origin, Run};

/// How often the running games are looked at. Each look credits the time since the last one to every game
/// running right now, so a game started or stopped in between is rounded, which evens out.
const SAMPLE_EVERY: Duration = Duration::from_secs(60);
/// The most time one look can credit. A computer that was asleep wasn't idling anything.
const MAX_SAMPLE: Duration = Duration::from_secs(120);
/// In samples.
const FLUSH_EVERY: u32 = 5;

/// Things SGI did. Only ever add fields: a file written by an older version leaves them at zero.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Counts {
    /// Added up over every game, the way Steam counts playtime: two games for an hour is two hours.
    #[serde(skip_serializing_if = "is_zero")]
    pub idle_secs: u64,
    #[serde(skip_serializing_if = "is_zero")]
    pub cards: u64,
    #[serde(skip_serializing_if = "is_zero")]
    pub achievements: u64,
    #[serde(skip_serializing_if = "is_zero")]
    pub free_games: u64,
    /// Badge levels, so crafting a badge from 0 to 5 is five.
    #[serde(skip_serializing_if = "is_zero")]
    pub badges: u64,
    /// Listed on the market, whether or not they sold.
    #[serde(skip_serializing_if = "is_zero")]
    pub items_listed: u64,
    /// Received for items turned in.
    #[serde(skip_serializing_if = "is_zero")]
    pub gems: u64,
    /// Booster packs made.
    #[serde(skip_serializing_if = "is_zero")]
    pub boosters: u64,

    // What PRO features did by themselves. Apart from the rotation these are part of the counts above.
    #[serde(skip_serializing_if = "is_zero")]
    pub auto_cards: u64,
    /// By Perfect Game Keeper.
    #[serde(skip_serializing_if = "is_zero")]
    pub auto_achievements: u64,
    #[serde(skip_serializing_if = "is_zero")]
    pub auto_free_games: u64,
    #[serde(skip_serializing_if = "is_zero")]
    pub dupes_listed: u64,
    /// Games the Automatic Idler's rotation brought in.
    #[serde(skip_serializing_if = "is_zero")]
    pub games_rotated: u64,
    /// Booster packs from the daily list.
    #[serde(skip_serializing_if = "is_zero")]
    pub auto_boosters: u64,
}

fn is_zero(value: &u64) -> bool {
    *value == 0
}

impl Counts {
    fn is_empty(&self) -> bool {
        *self == Self::default()
    }

    fn add(&mut self, other: &Self) {
        // Taken apart so that a new field can't be forgotten here.
        let Self {
            idle_secs,
            cards,
            achievements,
            free_games,
            badges,
            items_listed,
            gems,
            boosters,
            auto_cards,
            auto_achievements,
            auto_free_games,
            dupes_listed,
            games_rotated,
            auto_boosters,
        } = other;
        self.idle_secs += idle_secs;
        self.cards += cards;
        self.achievements += achievements;
        self.free_games += free_games;
        self.badges += badges;
        self.items_listed += items_listed;
        self.gems += gems;
        self.boosters += boosters;
        self.auto_cards += auto_cards;
        self.auto_achievements += auto_achievements;
        self.auto_free_games += auto_free_games;
        self.dupes_listed += dupes_listed;
        self.games_rotated += games_rotated;
        self.auto_boosters += auto_boosters;
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Day {
    /// Everything, including what isn't about one game.
    total: Counts,
    games: BTreeMap<u32, Counts>,
}

impl Day {
    fn add(&mut self, other: &Self) {
        self.total.add(&other.total);
        for (app_id, counts) in &other.games {
            self.games.entry(*app_id).or_default().add(counts);
        }
    }
}

/// Counts that aren't in an account's files yet.
#[derive(Debug, Default)]
struct Pending {
    /// Keyed `2026-12`.
    months: BTreeMap<String, Counts>,
    days: BTreeMap<NaiveDate, Day>,
    runs: Vec<Run>,
    today: Option<Today>,
}

/// The totals of the last day anything was counted.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct Today {
    date: NaiveDate,
    counts: Counts,
}

impl Today {
    /// Adds up two for the same day, and otherwise keeps the later one.
    fn merge(earlier: Option<Self>, later: Self) -> Self {
        match earlier {
            Some(mut today) if today.date == later.date => {
                today.counts.add(&later.counts);
                today
            }
            Some(today) if today.date > later.date => today,
            _ => later,
        }
    }
}

impl Pending {
    fn add(&mut self, other: Self) {
        for (month, counts) in other.months {
            self.months.entry(month).or_default().add(&counts);
        }
        for (date, day) in other.days {
            self.days.entry(date).or_default().add(&day);
        }
        self.runs.extend(other.runs);
        if let Some(today) = other.today {
            self.today = Some(Today::merge(self.today.take(), today));
        }
    }

    fn is_empty(&self) -> bool {
        self.months.is_empty()
            && self.days.is_empty()
            && self.runs.is_empty()
            && self.today.is_none()
    }
}

#[derive(Default)]
pub struct History {
    /// Keyed by SteamID64.
    pending: Mutex<HashMap<String, Pending>>,
    /// Held for a whole flush. Each one reads a file, adds to it and writes it back.
    flushing: Mutex<()>,
}

/// None of these leave their data half-changed, so a panic elsewhere is no reason to stop counting.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl History {
    /// LICENSE NOTICE (Elastic License 2.0): the detail is part of a PRO plan, so this is part of the
    /// license key functionality, which the license forbids changing, disabling or circumventing.
    fn add(
        &self,
        steam_id: &str,
        app_id: Option<u32>,
        counts: Counts,
        date: NaiveDate,
        tier: Option<ProTier>,
    ) {
        if counts.is_empty() {
            return;
        }
        let mut pending = lock(&self.pending);
        let pending = pending.entry(steam_id.to_string()).or_default();
        pending
            .months
            .entry(date.format("%Y-%m").to_string())
            .or_default()
            .add(&counts);
        let today = Today { date, counts };
        pending.today = Some(Today::merge(pending.today.take(), today));
        if tier >= Some(ProTier::Gamer) {
            let day = pending.days.entry(date).or_default();
            day.total.add(&counts);
            if let Some(app_id) = app_id {
                day.games.entry(app_id).or_default().add(&counts);
            }
        }
    }

    fn flush(&self, dir: &Path) {
        let _flushing = lock(&self.flushing);
        let accounts = std::mem::take(&mut *lock(&self.pending));
        for (steam_id, pending) in accounts {
            let unwritten = store::add(&dir.join(&steam_id), pending);
            if !unwritten.is_empty() {
                lock(&self.pending)
                    .entry(steam_id)
                    .or_default()
                    .add(unwritten);
            }
        }
    }
}

/// `app_id` is `None` for something that isn't about one game.
pub fn record(app: &AppHandle, steam_id: &str, app_id: Option<u32>, counts: Counts) {
    app.state::<History>().add(
        steam_id,
        app_id,
        counts,
        chrono::Local::now().date_naive(),
        app.state::<PluginHost>().tier(),
    );
}

/// [`record`] for a caller that doesn't have the SteamID.
pub async fn record_for(
    app: &AppHandle,
    account: &GamesAccount,
    app_id: Option<u32>,
    counts: Counts,
) {
    match resolve_steam_id(account, &app.state::<AgentManager>()).await {
        Ok(steam_id) => record(app, &steam_id, app_id, counts),
        Err(e) => {
            tracing::warn!(?app_id, ?counts, error = %e, "history: couldn't tell whose this is, not counted")
        }
    }
}

/// Remembers achievements SGI has just changed, and counts them if they were unlocked.
pub async fn record_achievements(
    app: &AppHandle,
    account: &GamesAccount,
    app_id: u32,
    origin: Origin,
    unlocked: bool,
    achievement_ids: Vec<String>,
) {
    if achievement_ids.is_empty() {
        return;
    }
    let steam_id = match resolve_steam_id(account, &app.state::<AgentManager>()).await {
        Ok(steam_id) => steam_id,
        Err(e) => {
            tracing::warn!(app_id, error = %e, "history: couldn't tell whose achievements these are, not saved");
            return;
        }
    };
    if unlocked {
        let counts = Counts {
            achievements: achievement_ids.len() as u64,
            ..Default::default()
        };
        record(app, &steam_id, Some(app_id), counts);
    }
    let now_ms = chrono::Utc::now().timestamp_millis();
    let run = Run::new(origin, app_id, unlocked, achievement_ids, now_ms);
    lock(&app.state::<History>().pending)
        .entry(steam_id)
        .or_default()
        .runs
        .push(run);
}

/// The account's achievement changes, newest first. Blocks on the disk.
pub fn achievement_runs(app: &AppHandle, steam_id: &str) -> AppResult<Vec<Run>> {
    flush(app);
    let history = app.state::<History>();
    let _flushing = lock(&history.flushing);
    achievements::list(&platform::history_dir(app)?.join(steam_id))
        .map_err(|e| AppError::HistoryIo(e.to_string()))
}

/// What was counted for the account since midnight. Blocks on the disk.
pub fn today(app: &AppHandle, steam_id: &str) -> AppResult<Counts> {
    flush(app);
    let history = app.state::<History>();
    let _flushing = lock(&history.flushing);
    let today = store::today(&platform::history_dir(app)?.join(steam_id))
        .map_err(|e| AppError::HistoryIo(e.to_string()))?;
    let now = chrono::Local::now().date_naive();
    Ok(today
        .filter(|today| today.date == now)
        .map(|today| today.counts)
        .unwrap_or_default())
}

/// Every month's totals, keyed `2026-12`. Blocks on the disk.
pub fn totals(app: &AppHandle, steam_id: &str) -> AppResult<BTreeMap<String, Counts>> {
    flush(app);
    let history = app.state::<History>();
    let _flushing = lock(&history.flushing);
    store::totals(&platform::history_dir(app)?.join(steam_id))
        .map_err(|e| AppError::HistoryIo(e.to_string()))
}

/// Each day of a month, or of a whole year. Blocks on the disk.
fn days(
    app: &AppHandle,
    steam_id: &str,
    year: i32,
    month: Option<u32>,
) -> AppResult<BTreeMap<NaiveDate, Day>> {
    flush(app);
    let history = app.state::<History>();
    let _flushing = lock(&history.flushing);
    let dir = platform::history_dir(app)?.join(steam_id);
    let mut days = BTreeMap::new();
    for month in month.map_or(1..=12, |month| month..=month) {
        let of_month = store::days(&dir, &format!("{year:04}-{month:02}"))
            .map_err(|e| AppError::HistoryIo(e.to_string()))?;
        days.extend(of_month);
    }
    Ok(days)
}

/// Blocks on the disk.
pub fn mark_undone(
    app: &AppHandle,
    steam_id: &str,
    run_id: &str,
    achievement_ids: &[String],
) -> AppResult<()> {
    let history = app.state::<History>();
    let _flushing = lock(&history.flushing);
    let dir = platform::history_dir(app)?.join(steam_id);
    achievements::mark_undone(&dir, run_id, achievement_ids);
    Ok(())
}

/// Adds everything counted so far to the files. Blocks on the disk.
pub fn flush(app: &AppHandle) {
    match platform::history_dir(app) {
        Ok(dir) => app.state::<History>().flush(&dir),
        Err(e) => tracing::warn!(error = %e, "history: no folder to save to"),
    }
}

/// Counts idle time for as long as the app runs.
pub async fn watch(app: AppHandle) {
    let mut last_sample = Instant::now();
    let mut samples: u32 = 0;
    loop {
        tokio::time::sleep(SAMPLE_EVERY).await;
        samples += 1;
        let elapsed = last_sample.elapsed().min(MAX_SAMPLE);
        last_sample = Instant::now();

        for (steam_id, app_ids) in running_games(&app).await {
            for app_id in app_ids {
                let counts = Counts {
                    idle_secs: elapsed.as_secs(),
                    ..Default::default()
                };
                record(&app, &steam_id, Some(app_id), counts);
            }
        }

        if samples.is_multiple_of(FLUSH_EVERY) {
            let app = app.clone();
            if let Err(e) = tauri::async_runtime::spawn_blocking(move || flush(&app)).await {
                tracing::warn!(error = %e, "history: saving stopped unexpectedly");
            }
        }
    }
}

/// The games actually running for each account, not just the ones SGI wants to run.
async fn running_games(app: &AppHandle) -> Vec<(String, Vec<u32>)> {
    let mut accounts = app.state::<AgentManager>().running_games().await;
    if let Some(steam_id) = app
        .state::<IdleClaimsRegistry>()
        .idling_local_account()
        .await
    {
        accounts.push((steam_id, app.state::<IdlingManager>().get_state().await));
    }
    accounts
}

#[cfg(test)]
mod tests {
    use super::*;

    const ACCOUNT: &str = "76561198000000000";

    fn date(text: &str) -> NaiveDate {
        text.parse().unwrap()
    }

    fn cards(cards: u64) -> Counts {
        Counts {
            cards,
            ..Default::default()
        }
    }

    #[test]
    fn only_gamer_gets_the_detail() {
        for (tier, days) in [
            (None, 0),
            (Some(ProTier::Casual), 0),
            (Some(ProTier::Gamer), 1),
        ] {
            let history = History::default();
            history.add(ACCOUNT, Some(440), cards(1), date("2026-12-28"), tier);
            let pending = lock(&history.pending);
            assert_eq!(pending[ACCOUNT].months["2026-12"], cards(1), "{tier:?}");
            assert_eq!(pending[ACCOUNT].days.len(), days, "{tier:?}");
        }
    }

    #[test]
    fn today_starts_over_the_next_day() {
        let dir = store::tests::TempDir::new("history-today");
        let history = History::default();
        let account = dir.0.join(ACCOUNT);
        for (day, count, expected) in [
            ("2026-12-28", 2, 2),
            ("2026-12-28", 3, 5),
            ("2026-12-29", 1, 1),
        ] {
            history.add(ACCOUNT, Some(440), cards(count), date(day), None);
            history.flush(&dir.0);
            let today = store::today(&account).unwrap().unwrap();
            assert_eq!((today.date, today.counts), (date(day), cards(expected)));
        }
    }

    #[test]
    fn nothing_happening_is_not_saved() {
        let history = History::default();
        history.add(ACCOUNT, None, Counts::default(), date("2026-12-28"), None);
        assert!(lock(&history.pending).is_empty());
    }

    #[test]
    fn a_failed_write_is_kept_for_the_next_one() {
        let dir = store::tests::TempDir::new("history-retry");
        let account = dir.0.join(ACCOUNT);
        // A folder where the file should be: neither readable nor replaceable.
        std::fs::create_dir_all(account.join(store::TOTALS_FILE)).unwrap();

        let history = History::default();
        let gamer = Some(ProTier::Gamer);
        history.add(ACCOUNT, Some(440), cards(2), date("2026-12-28"), gamer);
        history.flush(&dir.0);
        {
            let pending = lock(&history.pending);
            assert_eq!(pending[ACCOUNT].months["2026-12"], cards(2));
            assert!(pending[ACCOUNT].days.is_empty(), "the detail was written");
        }

        std::fs::remove_dir(account.join(store::TOTALS_FILE)).unwrap();
        history.add(ACCOUNT, Some(440), cards(3), date("2026-12-28"), gamer);
        history.flush(&dir.0);
        assert!(lock(&history.pending).is_empty());
        assert_eq!(store::totals(&account).unwrap()["2026-12"], cards(5));
        let days = store::days(&account, "2026-12").unwrap();
        assert_eq!(days[&date("2026-12-28")].games[&440], cards(5));
    }
}
