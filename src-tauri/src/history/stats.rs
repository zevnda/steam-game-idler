//! The detail behind the Statistics page and the recap, worked out from the saved days.

use std::collections::{BTreeMap, HashSet};

use chrono::NaiveDate;
use serde::Serialize;

use super::{Counts, Day};

/// How many games are kept for each thing that's counted. With a big rotation a year has thousands.
const TOP_GAMES: usize = 10;

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Detail {
    pub days: BTreeMap<NaiveDate, Counts>,
    /// The top ones for each count, in no particular order.
    pub games: Vec<GameCounts>,
    /// All of them, not just the top ones.
    pub game_count: usize,
    /// The game that idled the longest in each month, keyed `2026-12`.
    pub month_games: BTreeMap<String, GameCounts>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameCounts {
    pub app_id: u32,
    pub counts: Counts,
}

/// Every game in `days`, added up.
pub(super) fn games<'a>(days: impl IntoIterator<Item = &'a Day>) -> Vec<GameCounts> {
    let mut games: BTreeMap<u32, Counts> = BTreeMap::new();
    for day in days {
        for (app_id, counts) in &day.games {
            games.entry(*app_id).or_default().add(counts);
        }
    }
    games
        .into_iter()
        .map(|(app_id, counts)| GameCounts { app_id, counts })
        .collect()
}

/// Only out of `shown`, which is where hidden games have been left out.
pub(super) fn month_games(
    days: &BTreeMap<NaiveDate, Day>,
    shown: &[GameCounts],
) -> BTreeMap<String, GameCounts> {
    let shown: HashSet<u32> = shown.iter().map(|game| game.app_id).collect();
    let mut months: BTreeMap<String, Vec<&Day>> = BTreeMap::new();
    for (date, day) in days {
        months
            .entry(date.format("%Y-%m").to_string())
            .or_default()
            .push(day);
    }
    months
        .into_iter()
        .filter_map(|(month, days)| {
            let top = games(days)
                .into_iter()
                .filter(|game| shown.contains(&game.app_id) && game.counts.idle_secs > 0)
                .max_by_key(|game| game.counts.idle_secs)?;
            Some((month, top))
        })
        .collect()
}

pub(super) fn top_games(mut games: Vec<GameCounts>) -> Vec<GameCounts> {
    let measures: [fn(&Counts) -> u64; 5] = [
        |c| c.idle_secs,
        |c| c.cards,
        |c| c.achievements.max(0).unsigned_abs(),
        |c| c.free_games,
        |c| c.badges,
    ];
    let mut top = HashSet::new();
    for measure in measures {
        games.sort_by_key(|game| std::cmp::Reverse(measure(&game.counts)));
        top.extend(
            games
                .iter()
                .take(TOP_GAMES)
                .filter(|game| measure(&game.counts) > 0)
                .map(|game| game.app_id),
        );
    }
    games.retain(|game| top.contains(&game.app_id));
    games
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(games: &[(u32, u64, u64)]) -> Day {
        let mut day = Day::default();
        for (app_id, idle_secs, cards) in games {
            let counts = Counts {
                idle_secs: *idle_secs,
                cards: *cards,
                ..Default::default()
            };
            day.games.insert(*app_id, counts);
        }
        day
    }

    #[test]
    fn games_add_up_over_the_days() {
        let days: BTreeMap<NaiveDate, Day> = BTreeMap::from([
            (
                "2026-12-30".parse().unwrap(),
                day(&[(440, 60, 1), (730, 30, 0)]),
            ),
            ("2026-12-31".parse().unwrap(), day(&[(440, 60, 2)])),
        ]);
        let games = games(days.values());
        assert_eq!(games.len(), 2);
        assert_eq!((games[0].counts.idle_secs, games[0].counts.cards), (120, 3));
    }

    #[test]
    fn finds_each_months_game_without_hidden_ones() {
        let days: BTreeMap<NaiveDate, Day> = BTreeMap::from([
            (
                "2026-11-30".parse().unwrap(),
                day(&[(440, 60, 0), (730, 90, 0)]),
            ),
            (
                "2026-12-01".parse().unwrap(),
                day(&[(440, 60, 0), (570, 99, 0)]),
            ),
        ]);
        let mut shown = games(days.values());
        shown.retain(|game| game.app_id != 570);
        let top: Vec<_> = month_games(&days, &shown)
            .into_iter()
            .map(|(month, game)| (month, game.app_id))
            .collect();
        assert_eq!(top, [("2026-11".into(), 730), ("2026-12".into(), 440)]);
    }

    #[test]
    fn keeps_the_top_games_of_every_count() {
        // Game 100 idled the least, but is the only one with a card.
        let mut all: Vec<_> = (1..=99).map(|id| (id, u64::from(id) * 60, 0)).collect();
        all.push((100, 1, 1));
        let days: BTreeMap<NaiveDate, Day> =
            BTreeMap::from([("2026-12-30".parse().unwrap(), day(&all))]);
        let mut ids: Vec<u32> = top_games(games(days.values()))
            .iter()
            .map(|g| g.app_id)
            .collect();
        ids.sort_unstable();
        assert_eq!(ids, (90..=100).collect::<Vec<u32>>());
    }
}
