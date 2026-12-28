//! Every achievement SGI unlocked or locked in the last [`KEEP_DAYS`] days, for everyone, so that it can be
//! undone. Kept in `achievements.json` beside the account's totals.
//!
//! Undoing isn't recorded as a change of its own: it marks the original one as undone.

use std::collections::HashSet;
use std::io;
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::store;

pub(super) const FILE: &str = "achievements.json";
const KEEP_DAYS: i64 = 90;
const DAY_MS: i64 = 24 * 60 * 60 * 1000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Source {
    Unlocker,
    Manager,
}

/// Where a change came from.
#[derive(Debug, Clone, Copy)]
pub enum Origin {
    /// One thing the user did in the Achievement Manager.
    Manager,
    /// `session` is when the unlocker was started. Everything it unlocks in a game until it stops is one
    /// run.
    Unlocker { session: i64 },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Change {
    /// The names come from Steam when they're shown, so they're in the user's current language.
    pub id: String,
    pub at_ms: i64,
    #[serde(default)]
    pub undone: bool,
}

/// Changes to one game that belong together, all of them unlocks or all of them locks.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Run {
    pub id: String,
    pub source: Source,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    session: Option<i64>,
    pub app_id: u32,
    pub unlocked: bool,
    /// Oldest first, never empty.
    pub changes: Vec<Change>,
}

impl Run {
    pub(super) fn new(
        origin: Origin,
        app_id: u32,
        unlocked: bool,
        achievement_ids: Vec<String>,
        at_ms: i64,
    ) -> Self {
        let (source, session) = match origin {
            Origin::Manager => (Source::Manager, None),
            Origin::Unlocker { session } => (Source::Unlocker, Some(session)),
        };
        let kind = if unlocked { "unlock" } else { "lock" };
        Self {
            id: format!("{at_ms}-{app_id}-{kind}"),
            source,
            session,
            app_id,
            unlocked,
            changes: achievement_ids
                .into_iter()
                .map(|id| Change {
                    id,
                    at_ms,
                    undone: false,
                })
                .collect(),
        }
    }

    fn continues(&self, earlier: &Self) -> bool {
        self.session.is_some()
            && self.session == earlier.session
            && self.app_id == earlier.app_id
            && self.unlocked == earlier.unlocked
    }

    fn last_change_ms(&self) -> i64 {
        self.changes.last().map_or(0, |change| change.at_ms)
    }
}

fn merge(runs: &mut Vec<Run>, new_runs: &[Run], now_ms: i64) {
    for run in new_runs {
        match runs.iter_mut().rev().find(|earlier| run.continues(earlier)) {
            Some(earlier) => earlier.changes.extend_from_slice(&run.changes),
            None => runs.push(run.clone()),
        }
    }
    runs.retain(|run| run.last_change_ms() > now_ms - KEEP_DAYS * DAY_MS);
}

/// Whether it worked.
pub(super) fn add(dir: &Path, new_runs: &[Run], now_ms: i64) -> bool {
    store::update(&dir.join(FILE), |runs| merge(runs, new_runs, now_ms))
}

/// Newest first.
pub(super) fn list(dir: &Path) -> io::Result<Vec<Run>> {
    let mut runs: Vec<Run> = store::read(&dir.join(FILE))?;
    runs.sort_by_key(|run| std::cmp::Reverse(run.last_change_ms()));
    Ok(runs)
}

/// Returns what undoing it did: locking what the run unlocked, or the other way around.
pub(super) fn mark_undone(
    dir: &Path,
    run_id: &str,
    achievement_ids: &[String],
    now_ms: i64,
) -> Option<Run> {
    let mut undoing = None;
    let undone: HashSet<_> = achievement_ids.iter().collect();
    store::update(&dir.join(FILE), |runs: &mut Vec<Run>| {
        for run in runs.iter_mut().filter(|run| run.id == run_id) {
            for change in &mut run.changes {
                change.undone |= undone.contains(&change.id);
            }
            let ids = achievement_ids.to_vec();
            undoing = Some(Run::new(
                Origin::Manager,
                run.app_id,
                !run.unlocked,
                ids,
                now_ms,
            ));
        }
    });
    undoing
}

#[cfg(test)]
mod tests {
    use super::super::store::tests::TempDir;
    use super::*;

    const NOW: i64 = 1_800_000_000_000;

    fn run(origin: Origin, app_id: u32, unlocked: bool, id: &str, at_ms: i64) -> Run {
        Run::new(origin, app_id, unlocked, vec![id.to_string()], at_ms)
    }

    #[test]
    fn an_unlocker_session_is_one_run_per_game() {
        let session = Origin::Unlocker { session: 1 };
        let mut runs = Vec::new();
        merge(&mut runs, &[run(session, 400, true, "a", NOW)], NOW);
        merge(
            &mut runs,
            &[
                run(session, 620, true, "x", NOW + 1),
                run(session, 400, true, "b", NOW + 2),
                run(Origin::Unlocker { session: 2 }, 400, true, "c", NOW + 3),
                run(Origin::Manager, 400, true, "d", NOW + 4),
                run(Origin::Manager, 400, true, "e", NOW + 5),
            ],
            NOW,
        );
        let ids: Vec<Vec<&str>> = runs
            .iter()
            .map(|run| run.changes.iter().map(|c| c.id.as_str()).collect())
            .collect();
        assert_eq!(
            ids,
            [vec!["a", "b"], vec!["x"], vec!["c"], vec!["d"], vec!["e"]]
        );
    }

    #[test]
    fn old_runs_are_dropped() {
        let old = NOW - (KEEP_DAYS + 1) * DAY_MS;
        let mut runs = vec![run(Origin::Manager, 400, true, "a", old)];
        merge(&mut runs, &[run(Origin::Manager, 400, true, "b", NOW)], NOW);
        assert_eq!(runs.len(), 1);
        assert_eq!(runs[0].changes[0].id, "b");
    }

    #[test]
    fn lists_newest_first_and_remembers_what_was_undone() {
        let dir = TempDir::new("history-undo");
        let unlocked = Run::new(
            Origin::Manager,
            400,
            true,
            vec!["a".into(), "b".into()],
            NOW,
        );
        let locked = run(Origin::Manager, 400, false, "a", NOW + 1);
        assert!(add(&dir.0, &[unlocked.clone(), locked.clone()], NOW));
        let undoing = mark_undone(&dir.0, &unlocked.id, &["a".to_string()], NOW + 2);
        assert_eq!(undoing.map(|run| run.unlocked), Some(false));

        let runs = list(&dir.0).unwrap();
        assert_eq!(runs[0], locked, "only the run that was undone is marked");
        let undone: Vec<bool> = runs[1].changes.iter().map(|c| c.undone).collect();
        assert_eq!(undone, [true, false]);
    }
}
