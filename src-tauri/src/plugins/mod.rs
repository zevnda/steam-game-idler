//! Plugins: complete new features written by other developers, run as small separate apps inside this
//! one. A plugin has its own pages and its own background script, and shares only the account's Steam
//! connection.
//!
//! **A plugin never runs in the app's own page or process space.** Its background script runs in a
//! script engine with no access to anything ([`runtime`]), and its pages run in a sandboxed frame
//! ([`frame`]). The only way out of either is [`api`], which checks the plugin's granted
//! [`permissions`] on every call. Keep it that way: every Tauri command, saved Steam cookie and paid
//! feature check is one call away from code running in the main page.
//!
//! **Plugins only add.** They can't change or hook into existing features. Idling is the one thing
//! shared with the rest of the app, through `idling::claims`, because Steam only takes one list of
//! games per connection.
//!
//! **Agent mode only.** Plugins need the live Steam connection the local client doesn't give us.

pub mod activity;
pub mod api;
pub mod catalog;
pub mod commands;
pub mod connection;
pub mod discord;
pub mod features;
pub mod files;
pub mod folder;
pub mod frame;
pub mod host;
pub mod manifest;
pub mod messages;
pub mod package;
pub mod permissions;
pub mod revoked;
pub mod runtime;
pub mod socket;
pub mod storage;
pub mod web;
pub mod windows;

/// Everything that can go wrong for a plugin, as the stable code its developer sees. Kept apart from
/// `AppError`: these cross into plugin code, so none of them may carry detail about the app itself.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum PluginError {
    #[error("permission_denied: this plugin doesn't have the \"{0}\" permission")]
    PermissionDenied(String),
    #[error("invalid_argument: {0}")]
    InvalidArgument(String),
    #[error("invalid_manifest: {0}")]
    InvalidManifest(String),
    #[error("invalid_package: {0}")]
    InvalidPackage(String),
    #[error("not_signed: this plugin isn't signed, so it can't be installed")]
    NotSigned,
    #[error("revoked: SGI turned this plugin off because of a problem with it")]
    Revoked,
    #[error("needs_newer_app: this plugin needs SGI {0} or newer")]
    NeedsNewerApp(String),
    #[error("needs_pro: this plugin is part of a PRO plan")]
    NeedsPro,
    #[error("not_running: this plugin isn't running for this account")]
    NotRunning,
    /// The code SteamUtility or Steam answered with.
    #[error("{0}: the request to Steam failed")]
    Steam(String),
    /// One of the app's own features couldn't be started. Holds a code of its own.
    #[error("{0}: the feature couldn't be started")]
    NotStarted(String),
    #[error("request_failed: {0}")]
    RequestFailed(String),
    #[error("storage_failed: {0}")]
    Storage(String),
}

impl PluginError {
    /// The part before the colon, which plugins can branch on.
    pub fn code(&self) -> String {
        let text = self.to_string();
        text.split(':').next().unwrap_or(&text).to_string()
    }
}

pub type PluginResult<T> = Result<T, PluginError>;

impl serde::Serialize for PluginError {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}
