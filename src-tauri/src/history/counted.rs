//! Which achievements count, so that one can't be counted twice.
//!
//! What's counted is "achievements SGI unlocked that are still unlocked". Each one belongs to the moment it was
//! first unlocked, for good: locking it takes it off that day, and unlocking it again puts it back on that day. If
//! it moved to today instead, locking and unlocking the same achievements every month would win every month's
//! leaderboard. One the user had unlocked without SGI never counts, whatever they do with it here.
//!
//! Kept in `counted.json` beside the account's totals, and never sent anywhere.

use std::collections::BTreeMap;
use std::path::Path;

use super::{store, Recorded};

const FILE: &str = "counted.json";

/// By game, then by achievement: when it first counted, in milliseconds. Negative while it's locked again, and
/// [`NEVER`] if it wasn't unlocked with SGI. Only a number each, because some people have a hundred thousand.
type Counted = BTreeMap<u32, BTreeMap<String, i64>>;

const NEVER: i64 = 0;

/// One achievement more or less.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) struct Point {
    pub app_id: u32,
    /// The moment it belongs to, which can be long ago.
    pub at_ms: i64,
    /// 1 or -1.
    pub change: i64,
    /// See [`super::Pending::count`].
    pub detailed: bool,
}

/// Works out what the changes are worth. `None` if that couldn't be saved, and then none of it counts yet. Safe to
/// repeat with the same changes.
pub(super) fn apply(dir: &Path, recorded: &[Recorded]) -> Option<Vec<Point>> {
    let mut points = Vec::new();
    let saved = store::update(&dir.join(FILE), |counted: &mut Counted| {
        for Recorded { run, detailed } in recorded {
            let game = counted.entry(run.app_id).or_default();
            for change in &run.changes {
                let (at_ms, worth) = match (game.get(&change.id).copied(), run.unlocked) {
                    (None, true) => (change.at_ms, 1),
                    (None, false) => (NEVER, 0),
                    (Some(at_ms), true) if at_ms < 0 => (-at_ms, 1),
                    (Some(at_ms), false) if at_ms > 0 => (-at_ms, -1),
                    (Some(at_ms), _) => (at_ms, 0),
                };
                game.insert(change.id.clone(), at_ms);
                if worth != 0 {
                    points.push(Point {
                        app_id: run.app_id,
                        at_ms: at_ms.abs(),
                        change: worth,
                        detailed: *detailed,
                    });
                }
            }
        }
    });
    saved.then_some(points)
}

#[cfg(test)]
mod tests {
    use super::super::achievements::{Origin, Run};
    use super::super::store::tests::TempDir;
    use super::*;

    const DAY: i64 = 24 * 60 * 60 * 1000;
    const NOW: i64 = 1_800_000_000_000;

    fn change(dir: &TempDir, unlocked: bool, ids: &[&str], at_ms: i64) -> Vec<(i64, i64)> {
        let ids = ids.iter().map(ToString::to_string).collect();
        let run = Run::new(Origin::Manager, 440, unlocked, ids, at_ms);
        let recorded = Recorded {
            run,
            detailed: false,
        };
        let points = apply(&dir.0, &[recorded]).unwrap();
        points.iter().map(|p| (p.at_ms, p.change)).collect()
    }

    #[test]
    fn one_counts_once_and_on_the_day_it_was_first_unlocked() {
        let dir = TempDir::new("counted-once");
        assert_eq!(
            change(&dir, true, &["a", "b"], NOW),
            [(NOW, 1), (NOW, 1)],
            "unlocked"
        );
        assert_eq!(change(&dir, true, &["a"], NOW + 1), [], "already unlocked");
        for month in 1..4 {
            let later = NOW + month * 31 * DAY;
            assert_eq!(change(&dir, false, &["a"], later), [(NOW, -1)], "locked");
            assert_eq!(change(&dir, false, &["a"], later), [], "locked already");
            assert_eq!(change(&dir, true, &["a"], later + 1), [(NOW, 1)], "again");
        }
    }

    #[test]
    fn one_that_was_unlocked_without_sgi_never_counts() {
        let dir = TempDir::new("counted-never");
        for at_ms in [NOW, NOW + DAY] {
            assert_eq!(change(&dir, false, &["mine"], at_ms), []);
            assert_eq!(change(&dir, true, &["mine"], at_ms + 1), []);
        }
    }
}
