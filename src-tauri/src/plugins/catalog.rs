//! The list of approved plugins, for the Browse tab and for updates.
//!
//! It's one signed file in the plugins repository, along with the `.sgi` file of each release. The
//! signature is checked here before anything in it is believed, and a downloaded plugin is checked
//! again like any other when it's opened. So the hosts only have to deliver the files, not be
//! trusted: GitHub first, then the copy on R2 for regions where GitHub is unreliable.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::api::lock;
use super::manifest::{is_new_enough, Icon, ProTier, Translation};
use super::package::{is_signed, Package, MAX_PACKAGE_BYTES};
use super::permissions::{Permission, RiskLevel};
use super::{PluginError, PluginResult};

const LIST_FILE: &str = "list.json";
const LIST_HOST: &str =
    "https://raw.githubusercontent.com/zevnda/steam-game-idler-plugins/published/";
const RELEASES: &str = "https://github.com/zevnda/steam-game-idler-plugins/releases/download/";
const FALLBACK_HOST: &str = "https://cdn-steamgameidler.com/plugins/";

const APP_VERSION: &str = env!("CARGO_PKG_VERSION");
const MAX_LIST_BYTES: u64 = 10 * 1024 * 1024;
/// How long a list is used before it's worth asking for again.
const FRESH_FOR: Duration = Duration::from_secs(30 * 60);

#[derive(Default)]
pub struct Catalog(Mutex<Option<(Instant, Vec<Listed>)>>);

#[derive(Deserialize)]
struct SignedList {
    plugins: String,
    signature: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Listed {
    pub id: String,
    name: String,
    author: String,
    description: String,
    /// What's new in this version.
    #[serde(default)]
    changes: Option<String>,
    /// The same for the last few versions before it, newest first.
    #[serde(default)]
    older: Vec<OlderVersion>,
    /// Where to read the rest, if there's more than that.
    #[serde(default)]
    changelog: Option<String>,
    pub version: String,
    #[serde(default)]
    min_app_version: Option<String>,
    /// Whether this version of the app is new enough for it. Worked out here, never read from the list.
    #[serde(skip_deserializing)]
    supported: bool,
    /// The PRO plan it needs.
    #[serde(default)]
    pro: Option<ProTier>,
    #[serde(deserialize_with = "with_risk")]
    permissions: Vec<ListedPermission>,
    icon: Icon,
    icon_url: String,
    /// Made by this project rather than by someone else.
    #[serde(default)]
    official: bool,
    source: String,
    /// Where its file is, below [`RELEASES`] or [`FALLBACK_HOST`].
    download: String,
    #[serde(default)]
    screenshots: Vec<String>,
    /// When it was first published, and this version.
    #[serde(default)]
    added: Option<String>,
    #[serde(default)]
    updated: Option<String>,
    /// Of the download, in bytes.
    #[serde(default)]
    size: Option<u64>,
    /// Only the descriptions are used here.
    #[serde(default)]
    translations: BTreeMap<String, Translation>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct OlderVersion {
    version: String,
    changes: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ListedPermission {
    permission: Permission,
    risk: RiskLevel,
}

fn with_risk<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<Vec<ListedPermission>, D::Error> {
    let mut permissions: Vec<ListedPermission> = Vec::<Permission>::deserialize(deserializer)?
        .into_iter()
        .map(|permission| ListedPermission {
            risk: permission.risk(),
            permission,
        })
        .collect();
    permissions.sort_by_key(|permission| std::cmp::Reverse(permission.risk));
    Ok(permissions)
}

impl Catalog {
    pub async fn list(&self, refresh: bool) -> PluginResult<Vec<Listed>> {
        if !refresh {
            if let Some((read, list)) = &*lock(&self.0) {
                if read.elapsed() < FRESH_FOR {
                    return Ok(list.clone());
                }
            }
        }
        let bytes = download(LIST_HOST, LIST_FILE, MAX_LIST_BYTES).await?;
        let mut list = read_list(&bytes, is_signed)?;
        use_local_screenshots(&mut list);
        tracing::info!(plugins = list.len(), "plugins: read the approved list");
        *lock(&self.0) = Some((Instant::now(), list.clone()));
        Ok(list)
    }

    /// Downloads an approved plugin and returns where it was saved, to be inspected and installed
    /// like one the user picked.
    pub async fn fetch(&self, id: &str) -> PluginResult<PathBuf> {
        let listed = self
            .list(false)
            .await?
            .into_iter()
            .find(|listed| listed.id == id)
            .ok_or_else(|| PluginError::InvalidArgument("it isn't in the list".to_string()))?;
        let file = listed
            .download
            .strip_prefix(RELEASES)
            .ok_or_else(|| PluginError::InvalidPackage("its address is wrong".to_string()))?;
        let bytes = download(RELEASES, file, MAX_PACKAGE_BYTES).await?;
        let package = Package::open(&bytes)?;
        // Development builds open unsigned files, but one from the list always has a signature.
        if !package.signed {
            return Err(PluginError::NotSigned);
        }
        // Each release is signed by itself, so a host could still answer with another real one.
        if package.manifest.id != listed.id || package.manifest.version != listed.version {
            return Err(PluginError::InvalidPackage(
                "the download is a different plugin".to_string(),
            ));
        }
        // Checked to match the package's id, so it's safe as a file name.
        let path = std::env::temp_dir().join(format!("sgi-plugin-{id}.sgi"));
        std::fs::write(&path, &bytes).map_err(|e| PluginError::Storage(e.to_string()))?;
        tracing::info!(plugin = %id, version = %listed.version, "plugins: downloaded");
        Ok(path)
    }
}

/// `signed` is a parameter for the tests, which can't sign with the real key.
fn read_list(bytes: &[u8], signed: impl Fn(&[u8], &[u8]) -> bool) -> PluginResult<Vec<Listed>> {
    let unreadable = |e: serde_json::Error| PluginError::InvalidPackage(e.to_string());
    let list: SignedList = serde_json::from_slice(bytes).map_err(unreadable)?;
    if !signed(list.plugins.as_bytes(), list.signature.as_bytes()) {
        return Err(PluginError::NotSigned);
    }
    // One at a time, so a plugin using something added after this version (a new permission, say)
    // is left out here instead of hiding every other plugin.
    Ok(serde_json::from_str::<Vec<Value>>(&list.plugins)
        .map_err(unreadable)?
        .into_iter()
        .filter_map(|plugin| {
            let id = plugin["id"].to_string();
            serde_json::from_value::<Listed>(plugin)
                .map(|listed| Listed {
                    supported: is_new_enough(APP_VERSION, listed.min_app_version.as_deref()),
                    ..listed
                })
                .map_err(
                    |e| tracing::warn!(plugin = %id, error = %e, "plugins: left out of the list"),
                )
                .ok()
        })
        .collect())
}

async fn download(host: &str, file: &str, max_bytes: u64) -> PluginResult<Vec<u8>> {
    if let Some(bytes) = local_copy(file) {
        return Ok(bytes);
    }
    match get(&format!("{host}{file}"), max_bytes).await {
        Ok(bytes) => Ok(bytes),
        Err(e) => {
            tracing::warn!(%file, error = %e, "plugins: GitHub failed, trying R2");
            get(&format!("{FALLBACK_HOST}{file}"), max_bytes).await
        }
    }
}

pub async fn get(url: &str, max_bytes: u64) -> PluginResult<Vec<u8>> {
    let failed = |e: reqwest::Error| PluginError::RequestFailed(e.without_url().to_string());
    // A blocked host usually hangs instead of failing, so connecting gets a short limit of its own.
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(5))
        .read_timeout(Duration::from_secs(15))
        .build()
        .map_err(failed)?;
    let mut response = client
        .get(url)
        .send()
        .await
        .and_then(reqwest::Response::error_for_status)
        .map_err(failed)?;
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(failed)? {
        if (bytes.len() + chunk.len()) as u64 > max_bytes {
            return Err(PluginError::RequestFailed("it's too large".to_string()));
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

/// Development builds use `public/plugins.dev/` (git-ignored) instead of the real hosts when it
/// exists: `list.json`, the release files and `revoked.json`, all in the one folder. Signatures are still checked.
#[cfg(debug_assertions)]
pub fn local_copy(file: &str) -> Option<Vec<u8>> {
    let folder = concat!(env!("CARGO_MANIFEST_DIR"), "/../public/plugins.dev");
    std::fs::read(std::path::Path::new(folder).join(file.rsplit('/').next()?)).ok()
}

/// The dev server serves that folder too.
#[cfg(debug_assertions)]
fn use_local_screenshots(list: &mut [Listed]) {
    for screenshot in list.iter_mut().flat_map(|listed| &mut listed.screenshots) {
        let name = screenshot
            .rsplit('/')
            .next()
            .unwrap_or_default()
            .to_string();
        if local_copy(&name).is_some() {
            *screenshot = format!("/plugins.dev/{name}");
        }
    }
}

#[cfg(not(debug_assertions))]
pub fn local_copy(_file: &str) -> Option<Vec<u8>> {
    None
}

#[cfg(not(debug_assertions))]
fn use_local_screenshots(_list: &mut [Listed]) {}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn listed(id: &str, permissions: Value) -> Value {
        json!({
            "id": id, "name": "Test", "author": "Someone", "description": "Test.",
            "version": "1.0.0", "permissions": permissions, "iconUrl": "data:,",
            "icon": { "symbol": "icon.svg", "color": "#2f6fc4" }, "source": "https://github.com/a/b",
            "download": format!("{RELEASES}{id}-1.0.0/{id}-1.0.0.sgi"), "added": "2026",
        })
    }

    fn file(plugins: Value) -> Vec<u8> {
        json!({ "plugins": plugins.to_string(), "signature": "s" })
            .to_string()
            .into_bytes()
    }

    #[test]
    fn an_unsigned_list_is_refused() {
        let bytes = file(json!([listed("good", json!([]))]));
        assert!(matches!(
            read_list(&bytes, |_, _| false),
            Err(PluginError::NotSigned)
        ));
        assert!(matches!(
            read_list(&bytes, is_signed),
            Err(PluginError::NotSigned)
        ));
    }

    #[test]
    fn older_versions_are_read_and_not_needed() {
        let mut plugin = listed("with", json!([]));
        plugin["older"] = json!([{ "version": "0.9.0", "changes": "- A" }]);
        plugin["changelog"] = json!(null);
        let bytes = file(json!([plugin, listed("without", json!([]))]));
        let list = read_list(&bytes, |_, _| true).unwrap();
        assert_eq!(list[0].older[0].version, "0.9.0");
        assert!(list[1].older.is_empty());
    }

    #[test]
    fn a_plugin_for_a_newer_app_is_listed_but_marked() {
        let mut plugin = listed("later", json!([]));
        plugin["minAppVersion"] = json!("999.0.0");
        // Not something the list gets to say.
        plugin["supported"] = json!(true);
        let list = read_list(&file(json!([plugin])), |_, _| true).unwrap();
        assert!(!list[0].supported);
    }

    #[test]
    fn a_plugin_for_an_unknown_plan_is_left_out() {
        let with_pro = |id: &str, pro: Value| {
            let mut plugin = listed(id, json!([]));
            plugin["pro"] = pro;
            plugin
        };
        let bytes = file(json!([
            with_pro("free", json!(null)),
            with_pro("casual", json!("casual")),
            with_pro("later", json!("platinum")),
        ]));
        let list = read_list(&bytes, |_, _| true).unwrap();
        let plans: Vec<_> = list
            .iter()
            .map(|listed| (&*listed.id, listed.pro))
            .collect();
        assert_eq!(plans, [("free", None), ("casual", Some(ProTier::Casual))]);
    }

    #[test]
    fn a_plugin_from_the_future_does_not_hide_the_rest() {
        let bytes = file(json!([
            listed("future", json!(["telepathy"])),
            listed("good", json!(["notifications", "steam-web"])),
        ]));
        let list = read_list(&bytes, |_, _| true).unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].id, "good");
        assert!(list[0].supported);
        // Worst first, the order they're shown in.
        assert_eq!(list[0].permissions[0].permission, Permission::SteamWeb);
    }
}
