//! What SGI Cloud counted, waiting for the user's own computer to collect it. There it's added to their files as if it
//! had happened there, so My statistics, the leaderboard and undoing achievements don't need to know about the Cloud.
//!
//! Nothing may be counted twice or lost when a connection breaks halfway. So what's handed out is set aside under a
//! number first ([`collect`]), handed out again under the same one until it's confirmed, and only then deleted. The
//! computer remembers the last number it added ([`already_added`]).

use std::io;
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::{store, Pending};

#[cfg(not(feature = "desktop"))]
const WAITING: &str = "outbox.json";
#[cfg(not(feature = "desktop"))]
const HANDED_OUT: &str = "outbox_sent.json";
const ADDED: &str = "from_cloud.json";

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Parcel {
    /// Only ever goes up.
    pub id: i64,
    pub(super) counts: Pending,
}

/// Whether it worked.
#[cfg(not(feature = "desktop"))]
pub(super) fn keep(dir: &Path, counts: &Pending, now_ms: i64) -> bool {
    store::update(&dir.join(WAITING), |waiting: &mut Option<Parcel>| {
        let parcel = waiting.get_or_insert_with(|| Parcel {
            id: now_ms,
            counts: Pending::default(),
        });
        parcel.counts.add(counts.clone());
    })
}

#[cfg(not(feature = "desktop"))]
pub(super) fn collect(dir: &Path) -> io::Result<Option<Parcel>> {
    let (waiting, handed_out) = (dir.join(WAITING), dir.join(HANDED_OUT));
    // Only renamed, so the counts are never in both
    if !handed_out.exists() && waiting.exists() {
        std::fs::rename(&waiting, &handed_out)?;
    }
    store::read(&handed_out)
}

#[cfg(not(feature = "desktop"))]
pub(super) fn confirm(dir: &Path, id: i64) -> io::Result<()> {
    let handed_out = dir.join(HANDED_OUT);
    let parcel: Option<Parcel> = store::read(&handed_out)?;
    if parcel.is_some_and(|parcel| parcel.id == id) {
        std::fs::remove_file(handed_out)?;
    }
    Ok(())
}

pub(super) fn already_added(dir: &Path, id: i64) -> io::Result<bool> {
    let last: i64 = store::read(&dir.join(ADDED))?;
    Ok(id <= last)
}

pub(super) fn mark_added(dir: &Path, id: i64) -> bool {
    store::update(&dir.join(ADDED), |last: &mut i64| *last = id)
}

#[cfg(all(test, not(feature = "desktop")))]
mod tests {
    use super::super::store::tests::TempDir;
    use super::super::{achievements, board, Counts, History, Origin, Recorded, Run};
    use super::*;

    fn cards(cards: u64) -> Pending {
        let mut pending = Pending::default();
        let counts = Counts {
            cards,
            ..Default::default()
        };
        let day = "2027-01-02".parse().unwrap();
        pending.count(Some(440), counts, day, true);
        pending.board_days.insert(day, counts);
        pending
    }

    #[test]
    fn everything_arrives_once() {
        let (cloud, pc) = (TempDir::new("outbox-cloud"), TempDir::new("outbox-pc"));
        let account = pc.0.join("1");
        let joined = "2027-01-02T09:00:00Z".parse::<chrono::DateTime<chrono::Utc>>();
        board::start(&account, "me".into(), joined.unwrap().timestamp_millis()).unwrap();
        let history = History::default();
        let total = || store::totals(&account).unwrap()["2027-01"].cards;

        assert!(collect(&cloud.0).unwrap().is_none());
        assert!(keep(&cloud.0, &cards(2), 10) && keep(&cloud.0, &cards(1), 20));
        let parcel = collect(&cloud.0).unwrap().unwrap();
        assert_eq!(parcel.id, 10);
        history.receive(&pc.0, "1", parcel, true).unwrap();
        assert_eq!(total(), 3);

        // The answer got lost: it's handed out again, and what happened meanwhile waits
        assert!(keep(&cloud.0, &cards(5), 30));
        let again = collect(&cloud.0).unwrap().unwrap();
        assert_eq!(again.id, 10);
        history.receive(&pc.0, "1", again, true).unwrap();
        assert_eq!(total(), 3);
        confirm(&cloud.0, 99).unwrap();
        assert_eq!(collect(&cloud.0).unwrap().unwrap().id, 10);
        confirm(&cloud.0, 10).unwrap();

        let next = collect(&cloud.0).unwrap().unwrap();
        history.receive(&pc.0, "1", next, false).unwrap();
        assert_eq!(total(), 8);
        // Without the plan there are no days, but the leaderboard counts them all
        let days = store::days(&account, "2027-01").unwrap();
        assert_eq!(days.values().next().unwrap().total.cards, 3);
        let board = board::read(&account).unwrap().unwrap().unsent();
        assert_eq!(board.values().map(|scores| scores.cards).sum::<u64>(), 8);
    }

    #[test]
    fn unlocks_from_the_cloud_can_be_undone_and_count_once() {
        let (cloud, pc) = (TempDir::new("outbox-runs"), TempDir::new("outbox-runs-pc"));
        let now_ms = chrono::Utc::now().timestamp_millis();
        let ids = vec!["WIN".to_string()];
        let run = Run::new(Origin::Unlocker { session: 1 }, 440, true, ids, now_ms);
        let pending = Pending {
            runs: vec![Recorded {
                run,
                detailed: true,
            }],
            ..Default::default()
        };
        // Unlocked in the Cloud, locked and unlocked again there
        assert!(keep(&cloud.0, &pending, 10) && keep(&cloud.0, &pending, 11));
        let parcel = collect(&cloud.0).unwrap().unwrap();
        History::default()
            .receive(&pc.0, "1", parcel, true)
            .unwrap();
        let account = pc.0.join("1");
        let totals = store::totals(&account).unwrap();
        assert_eq!(
            totals.values().map(|month| month.achievements).sum::<i64>(),
            1
        );
        assert_eq!(achievements::list(&account).unwrap().len(), 1);
    }

    #[test]
    fn days_before_joining_the_leaderboard_never_count() {
        let pc = TempDir::new("outbox-board");
        let account = pc.0.join("1");
        let joined = "2027-01-03T09:00:00Z".parse::<chrono::DateTime<chrono::Utc>>();
        board::start(&account, "me".into(), joined.unwrap().timestamp_millis()).unwrap();
        let parcel = Parcel {
            id: 1,
            counts: cards(4),
        };
        History::default()
            .receive(&pc.0, "1", parcel, true)
            .unwrap();
        assert!(board::read(&account).unwrap().unwrap().unsent().is_empty());
        assert_eq!(store::totals(&account).unwrap()["2027-01"].cards, 4);
    }
}
