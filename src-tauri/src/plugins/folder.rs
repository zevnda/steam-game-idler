//! Loading a plugin straight from its folder while it's being developed, and again whenever a file in
//! it changes. **Development builds only**, the same as every other way of running an unsigned plugin.
//!
//! The folder is packed into an ordinary unsigned `.sgi` and installed like any other, so what a
//! developer sees behaves the same as what their users get.

use std::collections::HashMap;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::io::{Cursor, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use super::host::PluginHost;
use super::manifest::{Manifest, MANIFEST_FILE};
use super::package::{ALLOW_UNSIGNED, MAX_FILES, MAX_UNPACKED_BYTES, PAYLOAD_ENTRY};
use super::{catalog, PluginError, PluginResult};
use crate::platform;

const LOOK_EVERY: Duration = Duration::from_millis(700);
/// The plugins repository's `scripts/lib/pack.mjs` uses the same version.
const TABLER_ICONS: &str = "https://cdn.jsdelivr.net/npm/@tabler/icons@3.35.0/icons/outline/";

/// Starts looking for changes. Compiled down to nothing in a release.
pub fn watch(app: &AppHandle) {
    if !ALLOW_UNSIGNED {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        // What each folder looked like when it was last loaded, and the last time it was looked at.
        let mut seen: HashMap<String, (Option<u64>, u64)> = HashMap::new();
        loop {
            tokio::time::sleep(LOOK_EVERY).await;
            for (id, folder) in app.state::<PluginHost>().folders() {
                let looked_at = folder.clone();
                let Ok(now) =
                    tauri::async_runtime::spawn_blocking(move || fingerprint(&looked_at)).await
                else {
                    continue;
                };
                let (loaded, before) = seen.entry(id.clone()).or_insert((None, 0));
                // The same twice in a row: a build that's still writing its files isn't loaded.
                let settled = std::mem::replace(before, now) == now;
                if settled && *loaded != Some(now) {
                    *loaded = Some(now);
                    reload(&app, &id, &folder).await;
                }
            }
        }
    });
}

async fn reload(app: &AppHandle, id: &str, folder: &Path) {
    let host = app.state::<PluginHost>();
    let result = async {
        let bytes = pack(app, folder).await?;
        // The first look after installing it or starting the app, when usually nothing has changed.
        if host.is_installed(app, id, &bytes) {
            return Ok(());
        }
        let package = super::package::Package::open(&bytes)?;
        if package.manifest.id != id {
            return Err(PluginError::InvalidManifest(
                "the id changed, so load the folder again".to_string(),
            ));
        }
        // The developer's own permissions, added a moment ago in their editor.
        let permissions = package.manifest.permissions.clone();
        host.install(app, &bytes, permissions, Some(folder.to_path_buf()))?;
        tracing::info!(plugin = %id, "plugins: reloaded from its folder");
        Ok(())
    }
    .await;
    if let Err(e) = result {
        tracing::warn!(plugin = %id, error = %e, "plugins: couldn't load the changed folder");
        host.folder_failed(app, id, e.to_string());
    }
}

/// Packs a plugin's folder as an unsigned `.sgi`.
pub async fn pack(app: &AppHandle, folder: &Path) -> PluginResult<Vec<u8>> {
    if !ALLOW_UNSIGNED {
        return Err(PluginError::NotSigned);
    }
    let mut files = Vec::new();
    for (name, path) in list(folder)? {
        files.push((name, std::fs::read(path).map_err(unreadable)?));
    }
    use_tabler_icon(app, &mut files).await?;
    let payload = zip(&files)?;
    zip(&[(PAYLOAD_ENTRY.to_string(), payload)])
}

/// `"icon": { "tabler": "message-circle" }` is turned into a real file when a plugin is published, so
/// the same has to happen here. Each picture is kept after its first use, to work offline.
async fn use_tabler_icon(app: &AppHandle, files: &mut Vec<(String, Vec<u8>)>) -> PluginResult<()> {
    let Some(manifest) = files.iter_mut().find(|(name, _)| name == MANIFEST_FILE) else {
        return Ok(());
    };
    let mut json: Value = serde_json::from_slice(&manifest.1)
        .map_err(|e| PluginError::InvalidManifest(e.to_string()))?;
    let Some(name) = json["icon"]["tabler"].as_str().map(str::to_string) else {
        return Ok(());
    };
    if !name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') {
        return Err(PluginError::InvalidManifest(format!(
            "\"{name}\" isn't a Tabler icon name"
        )));
    }
    json["icon"] = json!({ "symbol": "icon.svg", "color": json["icon"]["color"] });
    manifest.1 = json.to_string().into_bytes();
    Manifest::parse(&manifest.1)?;

    let saved = platform::plugins_dir(app)
        .map_err(|e| PluginError::Storage(e.to_string()))?
        .join("icons")
        .join(format!("{name}.svg"));
    let picture = match std::fs::read(&saved) {
        Ok(picture) => picture,
        Err(_) => {
            let picture = catalog::get(&format!("{TABLER_ICONS}{name}.svg"), 100_000)
                .await
                .map_err(|e| {
                    PluginError::InvalidManifest(format!("couldn't get the icon \"{name}\": {e}"))
                })?;
            if let Some(dir) = saved.parent() {
                let _ = std::fs::create_dir_all(dir);
            }
            let _ = std::fs::write(&saved, &picture);
            picture
        }
    };
    files.push(("icon.svg".to_string(), picture));
    Ok(())
}

/// What `scripts/lib/pack.mjs` leaves out of a finished plugin.
fn is_left_out(name: &str) -> bool {
    let name = name.to_ascii_lowercase();
    name.starts_with('.')
        || matches!(
            name.as_str(),
            "node_modules"
                | "screenshots"
                | "package.json"
                | "package-lock.json"
                | "pnpm-lock.yaml"
                | "tsconfig.json"
                | "jsconfig.json"
        )
        || [".md", ".sgi", ".d.ts"]
            .iter()
            .any(|end| name.ends_with(end))
        || name.starts_with("license")
        || name.starts_with("licence")
}

/// Every file that goes in the plugin, by its path inside it.
fn list(folder: &Path) -> PluginResult<Vec<(String, PathBuf)>> {
    let mut found = Vec::new();
    let mut bytes = 0;
    let mut folders = vec![(String::new(), folder.to_path_buf())];
    while let Some((prefix, folder)) = folders.pop() {
        for entry in std::fs::read_dir(folder).map_err(unreadable)? {
            let entry = entry.map_err(unreadable)?;
            let name = entry.file_name().to_string_lossy().into_owned();
            if prefix.is_empty() && is_left_out(&name) {
                continue;
            }
            let about = entry.metadata().map_err(unreadable)?;
            let inside = format!("{prefix}{name}");
            if about.is_dir() {
                folders.push((format!("{inside}/"), entry.path()));
            } else if about.is_file() {
                bytes += about.len();
                found.push((inside, entry.path()));
            }
            // Before reading anything, in case someone picks their whole drive.
            if found.len() + folders.len() > MAX_FILES || bytes > MAX_UNPACKED_BYTES {
                return Err(PluginError::InvalidPackage(
                    "the folder has too much in it for a plugin".to_string(),
                ));
            }
        }
    }
    found.sort();
    Ok(found)
}

/// Changes whenever a file is added, removed or saved.
fn fingerprint(folder: &Path) -> u64 {
    let mut hasher = DefaultHasher::new();
    for (name, path) in list(folder).unwrap_or_default() {
        let about = std::fs::metadata(path).ok();
        name.hash(&mut hasher);
        about.as_ref().map(std::fs::Metadata::len).hash(&mut hasher);
        about
            .and_then(|about| about.modified().ok())
            .hash(&mut hasher);
    }
    hasher.finish()
}

fn zip(files: &[(String, Vec<u8>)]) -> PluginResult<Vec<u8>> {
    let failed = |e: zip::result::ZipError| PluginError::InvalidPackage(e.to_string());
    let mut writer = zip::ZipWriter::new(Cursor::new(Vec::new()));
    for (name, contents) in files {
        writer
            // No dates, so the same files are always the same bytes (see `reload`).
            .start_file(
                name,
                zip::write::SimpleFileOptions::default()
                    .last_modified_time(zip::DateTime::default()),
            )
            .map_err(failed)?;
        writer.write_all(contents).map_err(unreadable)?;
    }
    Ok(writer.finish().map_err(failed)?.into_inner())
}

fn unreadable(e: std::io::Error) -> PluginError {
    PluginError::InvalidPackage(format!("the folder can't be read: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_folder_packs_without_what_only_the_developer_needs() {
        let folder = std::env::temp_dir().join(format!("sgi-folder-{}", std::process::id()));
        for path in [
            "manifest.json",
            "ui/index.html",
            "ui/README.md",
            "README.md",
            "sgi.d.ts",
            ".git/config",
            "node_modules/x/index.js",
            "screenshots/one.png",
        ] {
            let path = folder.join(path);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, "1").unwrap();
        }
        let names: Vec<String> = list(&folder).unwrap().into_iter().map(|(n, _)| n).collect();
        let before = fingerprint(&folder);
        std::fs::write(folder.join("ui/index.html"), "22").unwrap();
        let after = fingerprint(&folder);
        std::fs::write(folder.join("README.md"), "333").unwrap();
        let unrelated = fingerprint(&folder);
        std::fs::remove_dir_all(&folder).unwrap();

        assert_eq!(names, ["manifest.json", "ui/README.md", "ui/index.html"]);
        assert_ne!(before, after);
        assert_eq!(after, unrelated);
    }
}
