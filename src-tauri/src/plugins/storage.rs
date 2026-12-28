//! A plugin's saved data: one JSON file of keys and values per plugin, and per account for a plugin
//! that runs per account. Lives next to the plugin's settings, never inside its own files, so an
//! update can replace those without touching it.

use std::collections::BTreeMap;
use std::path::PathBuf;

use serde_json::Value;

use super::{PluginError, PluginResult};
use crate::fs_utils::atomic_write_json;

/// Generous for saved state, small enough that rewriting the file on every change stays cheap.
const MAX_BYTES: usize = 10 * 1024 * 1024;
const MAX_KEY_BYTES: usize = 200;

pub struct Storage {
    path: PathBuf,
    values: BTreeMap<String, Value>,
    /// Size of every key and value as JSON, kept up to date so a write needn't re-measure the rest.
    bytes: usize,
    /// There's data that couldn't be read just now, so nothing may be written over it.
    unreadable: bool,
}

impl Storage {
    /// A missing file is an empty store. An unreadable one is too, but it's kept beside the new one:
    /// this is the plugin's only copy of the user's data.
    pub fn open(path: PathBuf) -> Self {
        let mut unreadable = false;
        let values: BTreeMap<String, Value> = match std::fs::read(&path) {
            Ok(json) => serde_json::from_slice(&json).unwrap_or_else(|e| {
                tracing::warn!(path = %path.display(), error = %e, "plugins: saved data is unreadable, starting empty");
                if let Err(e) = std::fs::rename(&path, path.with_extension("broken.json")) {
                    tracing::warn!(error = %e, "plugins: failed to set the unreadable data aside");
                }
                BTreeMap::new()
            }),
            Err(e) => {
                if e.kind() != std::io::ErrorKind::NotFound {
                    unreadable = true;
                    tracing::warn!(path = %path.display(), error = %e, "plugins: failed to read saved data");
                }
                BTreeMap::new()
            }
        };
        let bytes = values.iter().map(|(key, value)| size(key, value)).sum();
        Self {
            path,
            values,
            bytes,
            unreadable,
        }
    }

    pub fn get(&self, key: &str) -> Option<&Value> {
        self.values.get(key)
    }

    pub fn keys(&self, prefix: &str) -> Vec<&str> {
        self.values
            .range(prefix.to_string()..)
            .map(|(key, _)| key.as_str())
            .take_while(|key| key.starts_with(prefix))
            .collect()
    }

    pub fn set(&mut self, key: &str, value: Value) -> PluginResult<()> {
        if key.is_empty() || key.len() > MAX_KEY_BYTES {
            return Err(PluginError::InvalidArgument(format!(
                "a storage key must be 1-{MAX_KEY_BYTES} bytes"
            )));
        }
        let old = self.values.get(key).map_or(0, |old| size(key, old));
        let bytes = self.bytes - old + size(key, &value);
        if bytes > MAX_BYTES {
            return Err(PluginError::Storage("the 10 MB limit is full".to_string()));
        }
        let previous = self.values.insert(key.to_string(), value);
        if let Err(e) = self.save() {
            // Keep what's in memory matching what's on disk.
            match previous {
                Some(previous) => self.values.insert(key.to_string(), previous),
                None => self.values.remove(key),
            };
            return Err(e);
        }
        self.bytes = bytes;
        Ok(())
    }

    pub fn remove(&mut self, key: &str) -> PluginResult<()> {
        let Some(previous) = self.values.remove(key) else {
            return Ok(());
        };
        if let Err(e) = self.save() {
            self.values.insert(key.to_string(), previous);
            return Err(e);
        }
        self.bytes -= size(key, &previous);
        Ok(())
    }

    fn save(&self) -> PluginResult<()> {
        if self.unreadable {
            return Err(PluginError::Storage(
                "the saved data couldn't be read, so restart SGI and try again".to_string(),
            ));
        }
        let failed = |e: std::io::Error| {
            tracing::warn!(path = %self.path.display(), error = %e, "plugins: failed to save data");
            PluginError::Storage("the data couldn't be saved".to_string())
        };
        if let Some(parent) = self.path.parent() {
            std::fs::create_dir_all(parent).map_err(failed)?;
        }
        atomic_write_json(&self.path, &self.values).map_err(failed)
    }
}

fn size(key: &str, value: &Value) -> usize {
    key.len() + value.to_string().len()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn temp_file(name: &str) -> PathBuf {
        std::env::temp_dir().join(format!("sgi-storage-{name}-{}.json", std::process::id()))
    }

    #[test]
    fn data_that_cant_be_read_is_never_written_over() {
        // A folder stands in for a file another program has locked.
        let path = temp_file("locked");
        std::fs::create_dir_all(&path).unwrap();
        let mut storage = Storage::open(path.clone());
        let result = storage.set("a", json!(1));
        let untouched = path.is_dir();
        std::fs::remove_dir(&path).unwrap();
        assert!(result.is_err() && untouched);
        assert!(storage.get("a").is_none());
    }

    #[test]
    fn values_survive_reopening() {
        let path = temp_file("reopen");
        let _ = std::fs::remove_file(&path);
        let mut storage = Storage::open(path.clone());
        storage.set("chat:1", json!({ "read": true })).unwrap();
        storage.set("chat:2", json!([1, 2])).unwrap();
        storage.set("other", json!(null)).unwrap();
        storage.remove("chat:2").unwrap();

        let reopened = Storage::open(path.clone());
        assert_eq!(reopened.get("chat:1"), Some(&json!({ "read": true })));
        assert_eq!(reopened.keys("chat:"), ["chat:1"]);
        assert_eq!(reopened.keys(""), ["chat:1", "other"]);
        assert_eq!(reopened.bytes, storage.bytes);
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn the_size_limit_holds_and_replacing_frees_space() {
        let path = temp_file("limit");
        let _ = std::fs::remove_file(&path);
        let mut storage = Storage::open(path.clone());
        let big = json!("x".repeat(MAX_BYTES - 100));
        storage.set("a", big.clone()).unwrap();
        assert!(storage.set("b", json!("y".repeat(200))).is_err());
        assert_eq!(storage.get("b"), None);
        storage.set("a", json!(1)).unwrap();
        storage.set("b", big).unwrap();
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn unreadable_data_is_kept_aside() {
        let path = temp_file("broken");
        std::fs::write(&path, "not json").unwrap();
        assert!(Storage::open(path.clone()).keys("").is_empty());
        let aside = path.with_extension("broken.json");
        assert_eq!(std::fs::read_to_string(&aside).unwrap(), "not json");
        std::fs::remove_file(aside).unwrap();
    }
}
