//! Plugins the project owner has turned off for everyone, because of a problem found after they were
//! approved. The list is read from the project's API at startup, regularly while the app runs, and
//! before installing anything. When it can't be read the last one seen still applies, so going
//! offline doesn't bring a plugin back.

use std::path::Path;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::{catalog, PluginError, PluginResult};
use crate::fs_utils::atomic_write_json;

const LIST_URL: &str = "https://api.steamgameidler.com/api/plugins-revoked";
const MAX_BYTES: u64 = 1024 * 1024;
/// Short, because installing a plugin waits for this.
const TIMEOUT: Duration = Duration::from_secs(8);

pub const CHECK_EVERY: Duration = Duration::from_secs(15 * 60);
pub const SAVED_FILE: &str = "revoked.json";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Revoked {
    id: String,
    /// The last version it applies to, so a fixed one can be released. `None` is every version.
    #[serde(default)]
    through: Option<String>,
    /// It was harmful on purpose, so the user gets told what it could do.
    #[serde(default)]
    pub malicious: bool,
}

impl Revoked {
    pub fn covers(&self, id: &str, version: &str) -> bool {
        let parse = |version: &str| semver::Version::parse(version).ok();
        self.id == id
            && match self.through.as_deref().map(parse) {
                // A version that can't be read turns off too much rather than nothing.
                None | Some(None) => true,
                Some(Some(through)) => parse(version).is_none_or(|version| version <= through),
            }
    }
}

pub async fn fetch() -> PluginResult<Vec<Revoked>> {
    let bytes = match catalog::local_copy(SAVED_FILE) {
        Some(bytes) => bytes,
        None => tokio::time::timeout(TIMEOUT, catalog::get(LIST_URL, MAX_BYTES))
            .await
            .map_err(|_| PluginError::RequestFailed("it took too long".to_string()))??,
    };
    read_list(&bytes)
}

fn read_list(bytes: &[u8]) -> PluginResult<Vec<Revoked>> {
    #[derive(Deserialize)]
    struct List {
        plugins: Vec<Value>,
    }
    let list: List = serde_json::from_slice(bytes)
        .map_err(|e| PluginError::RequestFailed(format!("the answer can't be read: {e}")))?;
    // One at a time, so a mistake in one doesn't bring the others back.
    Ok(list
        .plugins
        .into_iter()
        .filter_map(|entry| {
            serde_json::from_value(entry)
                .map_err(|e| tracing::warn!(error = %e, "plugins: skipped a revoked entry"))
                .ok()
        })
        .collect())
}

pub fn read_saved(dir: &Path) -> Vec<Revoked> {
    let Ok(bytes) = std::fs::read(dir.join(SAVED_FILE)) else {
        return Vec::new();
    };
    serde_json::from_slice(&bytes).unwrap_or_else(|e| {
        tracing::warn!(error = %e, "plugins: the saved revoked list can't be read");
        Vec::new()
    })
}

pub fn save(dir: &Path, list: &[Revoked]) {
    let saved =
        std::fs::create_dir_all(dir).and_then(|()| atomic_write_json(&dir.join(SAVED_FILE), &list));
    if let Err(e) = saved {
        tracing::warn!(error = %e, "plugins: failed to save the revoked list");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(through: Option<&str>) -> Revoked {
        Revoked {
            id: "bad-plugin".to_string(),
            through: through.map(str::to_string),
            malicious: false,
        }
    }

    #[test]
    fn a_fixed_version_is_left_alone() {
        let revoked = entry(Some("1.9.0"));
        assert!(revoked.covers("bad-plugin", "1.2.0"));
        assert!(revoked.covers("bad-plugin", "1.9.0"));
        assert!(!revoked.covers("bad-plugin", "1.10.0"));
        assert!(!revoked.covers("other-plugin", "1.2.0"));
    }

    #[test]
    fn no_version_or_a_wrong_one_means_all_of_them() {
        for through in [None, Some("latest")] {
            assert!(entry(through).covers("bad-plugin", "99.0.0"));
        }
    }

    #[test]
    fn one_bad_entry_does_not_drop_the_rest() {
        let list = read_list(
            br#"{"plugins":[{"nope":1},{"id":"bad-plugin","through":null,"malicious":true,"later":1}]}"#,
        )
        .unwrap();
        assert_eq!(list.len(), 1);
        assert!(list[0].malicious);
        // An error page has to count as no answer, not as an empty list.
        assert!(read_list(b"<html>").is_err());
        assert!(read_list(b"{}").is_err());
    }
}
