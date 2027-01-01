//! What counts for the leaderboard, for an account that joined it on this computer: each day since then, and what of it
//! the server already has. Kept in `leaderboard.json` beside the account's totals. No file means it hasn't joined.
//!
//! Days are UTC here, unlike everywhere else in the history, so that a month ends at the same moment for everybody.

use std::collections::BTreeMap;
use std::fs;
use std::io::{self, ErrorKind};
use std::path::{Path, PathBuf};

use chrono::{DateTime, Days, NaiveDate, Utc};
use serde::{Deserialize, Serialize};

use super::{store, Counts};
use crate::fs_utils::atomic_write_json;

const FILE: &str = "leaderboard.json";
/// The server takes a day until its month is over, and a bit longer.
const KEEP_DAYS: u64 = 40;

/// Part of [`Counts`], with the names the server knows them by.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Scores {
    pub minutes: u64,
    pub cards: u64,
    pub achievements: u64,
    pub free_games: u64,
    pub badges: u64,
    pub packs: u64,
    pub gems: u64,
}

impl From<&Counts> for Scores {
    fn from(counts: &Counts) -> Self {
        Self {
            minutes: counts.idle_secs / 60,
            cards: counts.cards,
            achievements: counts.achievements.max(0).unsigned_abs(),
            free_games: counts.free_games,
            badges: counts.badges,
            packs: counts.boosters,
            gems: counts.gems,
        }
    }
}

#[derive(Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Day {
    counts: Counts,
    sent: Scores,
}

#[derive(Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Board {
    /// What the public board calls this account.
    pub id: String,
    joined_at_ms: i64,
    days: BTreeMap<NaiveDate, Day>,
}

impl Board {
    /// The days the server doesn't have like this yet.
    pub fn unsent(&self) -> BTreeMap<NaiveDate, Scores> {
        self.days
            .iter()
            .map(|(date, day)| (*date, Scores::from(&day.counts), day.sent))
            .filter(|(_, scores, sent)| scores != sent)
            .map(|(date, scores, _)| (date, scores))
            .collect()
    }
}

fn path(dir: &Path) -> PathBuf {
    dir.join(FILE)
}

pub(super) fn read(dir: &Path) -> io::Result<Option<Board>> {
    let path = path(dir);
    if !path.try_exists()? {
        return Ok(None);
    }
    let board: Board = store::read(&path)?;
    // A damaged file was moved aside. What it was called is gone, so the account has to join again.
    Ok(Some(board).filter(|board| !board.id.is_empty()))
}

/// The SteamIDs that have one, out of everything in the history folder.
pub(super) fn accounts(history: &Path) -> io::Result<Vec<String>> {
    let folders = match fs::read_dir(history) {
        Ok(folders) => folders,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e),
    };
    Ok(folders
        .filter_map(Result::ok)
        .filter(|folder| path(&folder.path()).exists())
        .filter_map(|folder| folder.file_name().into_string().ok())
        .collect())
}

/// Starts from zero.
pub(super) fn start(dir: &Path, id: String, now_ms: i64) -> io::Result<()> {
    fs::create_dir_all(dir)?;
    let board = Board {
        id,
        joined_at_ms: now_ms,
        days: BTreeMap::new(),
    };
    atomic_write_json(&path(dir), &board)
}

pub(super) fn end(dir: &Path) -> io::Result<()> {
    match fs::remove_file(path(dir)) {
        Err(e) if e.kind() != ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}

/// `achievements` are the moments they belong to, and 1 or -1. Whether it worked, which is also so if the account
/// hasn't joined.
pub(super) fn add(
    dir: &Path,
    days: &BTreeMap<NaiveDate, Counts>,
    achievements: &[(i64, i64)],
) -> bool {
    if !path(dir).exists() {
        return true;
    }
    store::update(&path(dir), |board: &mut Board| {
        let joined = DateTime::<Utc>::from_timestamp_millis(board.joined_at_ms);
        // Everything counted here is from after joining. What SGI Cloud did can be from days before
        let since = joined.map(|at| at.date_naive()).unwrap_or_default();
        for (date, counts) in days.iter().filter(|(date, _)| **date >= since) {
            board.days.entry(*date).or_default().counts.add(counts);
        }
        for (at_ms, change) in achievements {
            let date = DateTime::<Utc>::from_timestamp_millis(*at_ms).map(|at| at.date_naive());
            // One from before joining doesn't count, and neither does locking it now.
            if let Some(date) = date.filter(|_| *at_ms >= board.joined_at_ms) {
                let day = board.days.entry(date).or_default();
                day.counts.achievements = (day.counts.achievements + change).max(0);
            }
        }
        let newest = board.days.keys().next_back().copied();
        if let Some(oldest) = newest.and_then(|day| day.checked_sub_days(Days::new(KEEP_DAYS))) {
            board.days.retain(|date, _| *date >= oldest);
        }
    })
}

/// Remembers what the server has. Something may have been counted meanwhile, so it's told what was sent.
pub(super) fn mark_sent(dir: &Path, sent: &BTreeMap<NaiveDate, Scores>) -> bool {
    if !path(dir).exists() {
        return true;
    }
    store::update(&path(dir), |board: &mut Board| {
        for (date, scores) in sent {
            if let Some(day) = board.days.get_mut(date) {
                day.sent = *scores;
            }
        }
    })
}

#[cfg(test)]
mod tests {
    use super::super::store::tests::TempDir;
    use super::*;

    fn cards(day: &str, cards: u64) -> BTreeMap<NaiveDate, Counts> {
        let counts = Counts {
            cards,
            idle_secs: 90,
            ..Default::default()
        };
        BTreeMap::from([(day.parse().unwrap(), counts)])
    }

    fn at(time: &str) -> i64 {
        time.parse::<DateTime<Utc>>().unwrap().timestamp_millis()
    }

    fn unsent(dir: &TempDir) -> Vec<(String, u64, u64)> {
        let board = read(&dir.0).unwrap().unwrap();
        let days = board.unsent().into_iter();
        days.map(|(date, s)| (date.to_string(), s.cards, s.achievements))
            .collect()
    }

    #[test]
    fn nothing_is_kept_for_an_account_that_has_not_joined() {
        let dir = TempDir::new("board-none");
        assert!(add(&dir.0, &cards("2026-12-28", 3), &[]));
        assert!(read(&dir.0).unwrap().is_none());
        start(&dir.0, "me".into(), at("2026-12-28T12:00:00Z")).unwrap();
        assert!(unsent(&dir).is_empty(), "starts from zero");
        end(&dir.0).unwrap();
        end(&dir.0).unwrap();
        assert!(read(&dir.0).unwrap().is_none());
    }

    #[test]
    fn only_what_changed_is_sent() {
        let dir = TempDir::new("board-sent");
        start(&dir.0, "me".into(), at("2026-12-28T12:00:00Z")).unwrap();
        add(&dir.0, &cards("2026-12-28", 3), &[]);
        let sent = read(&dir.0).unwrap().unwrap().unsent();
        // Counted while it was being sent.
        add(&dir.0, &cards("2026-12-29", 1), &[]);
        assert!(mark_sent(&dir.0, &sent));
        assert_eq!(unsent(&dir), [("2026-12-29".to_string(), 1, 0)]);
        add(&dir.0, &cards("2026-12-28", 1), &[]);
        assert_eq!(unsent(&dir)[0], ("2026-12-28".to_string(), 4, 0));
    }

    #[test]
    fn achievements_stay_on_their_day_and_older_ones_never_count() {
        let dir = TempDir::new("board-achievements");
        start(&dir.0, "me".into(), at("2026-12-05T12:00:00Z")).unwrap();
        let (before, first) = (at("2026-12-05T11:00:00Z"), at("2026-12-05T13:00:00Z"));
        add(
            &dir.0,
            &BTreeMap::new(),
            &[(before, 1), (first, 1), (first, 1)],
        );
        assert_eq!(unsent(&dir), [("2026-12-05".to_string(), 0, 2)]);
        let sent = read(&dir.0).unwrap().unwrap().unsent();
        mark_sent(&dir.0, &sent);
        add(&dir.0, &BTreeMap::new(), &[(before, -1), (first, -1)]);
        assert_eq!(unsent(&dir), [("2026-12-05".to_string(), 0, 1)]);
    }

    #[test]
    fn days_long_over_are_dropped() {
        let dir = TempDir::new("board-old");
        start(&dir.0, "me".into(), 0).unwrap();
        for day in ["2026-10-01", "2026-12-01", "2026-12-28"] {
            add(&dir.0, &cards(day, 1), &[]);
        }
        let days: Vec<_> = unsent(&dir).into_iter().map(|(day, ..)| day).collect();
        assert_eq!(days, ["2026-12-01", "2026-12-28"]);
    }

    /// The server refuses names it doesn't know.
    #[test]
    fn has_the_names_the_server_uses() {
        let json = serde_json::to_string(&Scores::default()).unwrap();
        assert_eq!(
            json,
            r#"{"minutes":0,"cards":0,"achievements":0,"free_games":0,"badges":0,"packs":0,"gems":0}"#
        );
    }
}
