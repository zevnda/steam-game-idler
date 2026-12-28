//! An account's history files: `today.json`, `totals.json` with a line per month, and `days/2026-12.json` with each
//! day's detail. The detail has a file per month because it's rewritten on every save, and with a big
//! rotation a year of it is a few megabytes.

use std::collections::BTreeMap;
use std::fs;
use std::io::{self, ErrorKind};
use std::path::{Path, PathBuf};

use chrono::NaiveDate;
use serde::{de::DeserializeOwned, Serialize};

use super::{achievements, board, counted, Counts, Day, Pending, Today};
use crate::fs_utils::atomic_write_json;

pub(super) const TOTALS_FILE: &str = "totals.json";
const TODAY_FILE: &str = "today.json";

type Totals = BTreeMap<String, Counts>;
type Days = BTreeMap<NaiveDate, Day>;

fn days_file(dir: &Path, month: &str) -> PathBuf {
    dir.join("days").join(format!("{month}.json"))
}

pub(super) fn totals(dir: &Path) -> io::Result<Totals> {
    read(&dir.join(TOTALS_FILE))
}

pub(super) fn days(dir: &Path, month: &str) -> io::Result<Days> {
    read(&days_file(dir, month))
}

pub(super) fn today(dir: &Path) -> io::Result<Option<Today>> {
    read(&dir.join(TODAY_FILE))
}

/// Returns whatever couldn't be written.
pub(super) fn add(dir: &Path, mut pending: Pending) -> Pending {
    let mut unwritten = Pending::default();

    // First, because it adds to everything below.
    let recorded = std::mem::take(&mut pending.runs);
    let points = if recorded.is_empty() {
        Some(Vec::new())
    } else {
        counted::apply(dir, &recorded)
    };
    match points {
        Some(points) => {
            points
                .into_iter()
                .for_each(|p| pending.count_achievement(p));
            let runs: Vec<_> = recorded.iter().map(|r| r.run.clone()).collect();
            let now_ms = chrono::Utc::now().timestamp_millis();
            if !runs.is_empty() && !achievements::add(dir, &runs, now_ms) {
                // They won't be counted a second time.
                unwritten.runs = recorded;
            }
        }
        None => unwritten.runs = recorded,
    }

    if !pending.months.is_empty() {
        let result = update(&dir.join(TOTALS_FILE), |totals: &mut Totals| {
            for (month, counts) in &pending.months {
                totals.entry(month.clone()).or_default().add_saved(counts);
            }
        });
        if !result {
            unwritten.months = pending.months;
        }
    }

    let mut by_month: BTreeMap<String, Days> = BTreeMap::new();
    for (date, day) in pending.days {
        by_month
            .entry(date.format("%Y-%m").to_string())
            .or_default()
            .insert(date, day);
    }
    for (month, new_days) in by_month {
        let result = update(&days_file(dir, &month), |days: &mut Days| {
            for (date, day) in &new_days {
                days.entry(*date).or_default().add_saved(day);
            }
        });
        if !result {
            unwritten.days.extend(new_days);
        }
    }

    if let Some(today) = pending.today {
        let result = update(&dir.join(TODAY_FILE), |saved: &mut Option<Today>| {
            *saved = Some(Today::merge(saved.take(), today.clone()));
        });
        if !result {
            unwritten.today = Some(today);
        }
    }

    let has_board = !pending.board_days.is_empty() || !pending.board_achievements.is_empty();
    if has_board && !board::add(dir, &pending.board_days, &pending.board_achievements) {
        unwritten.board_days = pending.board_days;
        unwritten.board_achievements = pending.board_achievements;
    }

    unwritten
}

/// Whether it worked.
pub(super) fn update<T: Default + Serialize + DeserializeOwned>(
    path: &Path,
    change: impl FnOnce(&mut T),
) -> bool {
    let result = read(path).and_then(|mut value| {
        change(&mut value);
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        atomic_write_json(path, &value)
    });
    if let Err(e) = &result {
        tracing::warn!(path = %path.display(), error = %e, "history: couldn't save, trying again later");
    }
    result.is_ok()
}

/// A file that can't be understood is moved aside and started again. One that can't be opened is an
/// error instead, because it's probably fine and starting again would wipe it.
pub(super) fn read<T: Default + DeserializeOwned>(path: &Path) -> io::Result<T> {
    let json = match fs::read(path) {
        Ok(json) => json,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(T::default()),
        Err(e) => return Err(e),
    };
    match serde_json::from_slice(&json) {
        Ok(value) => Ok(value),
        Err(e) => {
            let aside = path.with_extension(format!("{}.broken", chrono::Utc::now().timestamp()));
            tracing::warn!(path = %path.display(), aside = %aside.display(), error = %e, "history: file is damaged, starting a new one");
            fs::rename(path, aside)?;
            Ok(T::default())
        }
    }
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;

    pub(in crate::history) struct TempDir(pub PathBuf);

    impl TempDir {
        pub fn new(name: &str) -> Self {
            let dir = std::env::temp_dir().join(format!("sgi-{name}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&dir);
            fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn pending(date: &str, app_id: u32, idle_secs: u64) -> Pending {
        let counts = Counts {
            idle_secs,
            ..Default::default()
        };
        let day = Day {
            total: counts,
            games: BTreeMap::from([(app_id, counts)]),
        };
        Pending {
            months: BTreeMap::from([(date[..7].to_string(), counts)]),
            days: BTreeMap::from([(date.parse().unwrap(), day)]),
            ..Default::default()
        }
    }

    #[test]
    fn adds_to_what_is_already_there() {
        let dir = TempDir::new("history-add");
        for (date, app_id, secs) in [
            ("2026-12-31", 440, 60),
            ("2026-12-31", 570, 60),
            ("2026-12-31", 440, 30),
            ("2027-01-01", 440, 60),
        ] {
            assert!(add(&dir.0, pending(date, app_id, secs)).is_empty());
        }

        let totals = totals(&dir.0).unwrap();
        assert_eq!(totals["2026-12"].idle_secs, 150);
        assert_eq!(totals["2027-01"].idle_secs, 60);
        let december = days(&dir.0, "2026-12").unwrap();
        let day = &december[&"2026-12-31".parse().unwrap()];
        assert_eq!(day.total.idle_secs, 150);
        assert_eq!(day.games[&440].idle_secs, 90);
        assert_eq!(days(&dir.0, "2027-01").unwrap().len(), 1);
    }

    #[test]
    fn a_damaged_file_is_kept_aside() {
        let dir = TempDir::new("history-damaged");
        fs::write(dir.0.join(TOTALS_FILE), "{ \"2026-1").unwrap();
        assert!(add(&dir.0, pending("2026-12-28", 440, 60)).is_empty());
        assert_eq!(totals(&dir.0).unwrap()["2026-12"].idle_secs, 60);
        let kept = fs::read_dir(&dir.0)
            .unwrap()
            .filter_map(Result::ok)
            .any(|entry| entry.path().extension().is_some_and(|ext| ext == "broken"));
        assert!(kept);
    }

    #[test]
    fn reads_a_file_from_a_version_with_other_fields() {
        let totals: Totals =
            serde_json::from_str(r#"{"2026-12":{"cards":3,"somethingNew":1}}"#).unwrap();
        assert_eq!(totals["2026-12"].cards, 3);
        assert_eq!(totals["2026-12"].idle_secs, 0);
    }
}
