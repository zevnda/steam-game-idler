//! Takes the place of `plugins` in a build without a window, where plugins don't run: what the rest of the
//! crate tells them goes nowhere, and only the parts that are used without any plugin are real.

#[derive(Debug, thiserror::Error)]
pub enum PluginError {
    #[error("invalid_argument: {0}")]
    InvalidArgument(String),
}

pub type PluginResult<T> = Result<T, PluginError>;

#[path = "plugins/messages.rs"]
pub mod messages;

pub mod manifest {
    #[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
    pub enum ProTier {
        Casual,
        Gamer,
    }
}

pub mod host {
    use std::sync::Mutex;

    use serde_json::Value;

    use super::manifest::ProTier;
    use crate::host::AppHandle;

    #[derive(Default)]
    pub struct PluginHost {
        tier: Mutex<Option<ProTier>>,
    }

    impl PluginHost {
        pub fn set_tier(&self, _: &AppHandle, tier: Option<ProTier>) {
            *self.tier.lock().unwrap() = tier;
        }

        pub fn tier(&self) -> Option<ProTier> {
            *self.tier.lock().unwrap()
        }

        pub fn account_online(&self, _: &AppHandle, _username: &str, _steam_id: &str) {}
        pub fn account_dropped(&self, _username: &str) {}
        pub fn account_offline(&self, _username: &str) {}
        pub fn steam_event(&self, _username: &str, _name: &str, _payload: Value) {}
        pub fn plugin_event(&self, _id: &str, _account: Option<&str>, _event: &str, _data: Value) {}
    }
}

pub mod activity {
    use crate::history::Counts;
    use crate::host::AppHandle;

    pub fn changed(_: &AppHandle, _username: &str) {}
    pub fn did(_: &AppHandle, _steam_id: &str, _app_id: Option<u32>, _counts: &Counts) {}
    pub fn unlocked(_: &AppHandle, _steam_id: &str, _app_id: u32, _achievement_ids: &[String]) {}
}
