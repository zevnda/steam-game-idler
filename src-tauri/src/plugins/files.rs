//! Files and folders on the user's computer, one at a time and only ones the user picked.
//!
//! There's no permission for this: picking something in the system's own dialog is the permission. A
//! plugin never learns where anything is. It gets an id and a name, and the id keeps working after a
//! restart, until the plugin is removed or lets go of it.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;
use tokio::sync::oneshot;

use super::api::lock;
use super::manifest::is_windows_device;
use super::{PluginError, PluginResult};
use crate::fs_utils::atomic_write_json;

const MAX_READ_BYTES: u64 = 50 * 1024 * 1024;
const MAX_LISTED: usize = 10_000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Picked {
    path: PathBuf,
    folder: bool,
    /// Whether the plugin may change it, which the dialog said when it was picked.
    write: bool,
}

pub struct Files {
    saved_at: PathBuf,
    picked: Mutex<BTreeMap<String, Picked>>,
    /// Held while a dialog is open, so a plugin can't stack them.
    asking: tokio::sync::Mutex<()>,
}

#[derive(Debug, Serialize)]
pub struct Handle {
    id: String,
    name: String,
    folder: bool,
    write: bool,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct Pick {
    folder: bool,
    multiple: bool,
    write: bool,
    extensions: Vec<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveAs {
    name: String,
    body_b64: String,
}

/// A picked file, or something inside a picked folder.
#[derive(Deserialize)]
pub struct Target {
    id: String,
    #[serde(default)]
    path: String,
}

impl Target {
    pub fn id(&self) -> &str {
        &self.id
    }
}

#[derive(Debug, Serialize)]
pub struct Entry {
    name: String,
    folder: bool,
    size: u64,
}

impl Files {
    pub fn open(saved_at: PathBuf) -> Self {
        let picked = std::fs::read(&saved_at)
            .ok()
            .and_then(|json| serde_json::from_slice(&json).ok())
            .unwrap_or_default();
        Self {
            saved_at,
            picked: Mutex::new(picked),
            asking: tokio::sync::Mutex::default(),
        }
    }

    /// Asks the user to pick. Empty if they cancelled.
    pub async fn pick(
        &self,
        app: &AppHandle,
        plugin: &str,
        request: Pick,
    ) -> PluginResult<Vec<Handle>> {
        let _asking = self.one_at_a_time()?;
        let what = match (request.folder, request.write) {
            (true, true) => "choose a folder it can read and change",
            (true, false) => "choose a folder it can read",
            (false, true) => "choose a file it can read and change",
            (false, false) => "choose a file it can read",
        };
        let mut dialog = dialog(app, plugin, what);
        let extensions: Vec<&str> = request.extensions.iter().map(String::as_str).collect();
        if !extensions.is_empty() {
            dialog = dialog.add_filter(extensions.join(", "), &extensions);
        }
        let (answer, answered) = oneshot::channel();
        if request.folder {
            dialog.pick_folder(|path| drop(answer.send(path.map(|path| vec![path]))));
        } else if request.multiple {
            dialog.pick_files(|paths| drop(answer.send(paths)));
        } else {
            dialog.pick_file(|path| drop(answer.send(path.map(|path| vec![path]))));
        }

        let mut handles = Vec::new();
        for path in answered.await.ok().flatten().unwrap_or_default() {
            let path = path
                .into_path()
                .and_then(|path| Ok(std::fs::canonicalize(path)?))
                .map_err(|e| failed(&e))?;
            if request.folder {
                refuse_own_data(app, &path)?;
            }
            handles.push(self.add(Picked {
                path,
                folder: request.folder,
                write: request.write,
            })?);
        }
        Ok(handles)
    }

    /// Asks the user where to save something, and saves it. False if they cancelled.
    pub async fn save_as(
        &self,
        app: &AppHandle,
        plugin: &str,
        request: SaveAs,
    ) -> PluginResult<bool> {
        let _asking = self.one_at_a_time()?;
        let contents = decode(&request.body_b64)?;
        if !is_plain_name(&request.name) {
            return Err(bad("file name"));
        }
        let (answer, answered) = oneshot::channel();
        dialog(app, plugin, "choose where to save this file")
            .set_file_name(&request.name)
            .save_file(|path| drop(answer.send(path)));
        let Some(path) = answered.await.ok().flatten() else {
            return Ok(false);
        };
        let path = path.into_path().map_err(|e| failed(&e))?;
        std::fs::write(path, contents).map_err(|e| failed(&e))?;
        Ok(true)
    }

    /// Everything picked before that's still there.
    pub fn picked(&self) -> Vec<Handle> {
        lock(&self.picked)
            .iter()
            .filter(|(_, picked)| picked.path.exists())
            .map(|(id, picked)| handle(id, picked))
            .collect()
    }

    pub fn forget(&self, id: &str) -> PluginResult<()> {
        let mut picked = lock(&self.picked);
        picked.remove(id);
        atomic_write_json(&self.saved_at, &*picked).map_err(|e| failed(&e))
    }

    pub fn list(&self, target: &Target) -> PluginResult<Vec<Entry>> {
        let path = self.find(target, false)?;
        let mut entries = Vec::new();
        for entry in std::fs::read_dir(path).map_err(|e| failed(&e))?.flatten() {
            let Ok(about) = entry.metadata() else {
                continue;
            };
            // `metadata` here doesn't follow links, and `find` wouldn't open one anyway.
            if about.is_symlink() || entries.len() == MAX_LISTED {
                continue;
            }
            entries.push(Entry {
                name: entry.file_name().to_string_lossy().into_owned(),
                folder: about.is_dir(),
                size: about.len(),
            });
        }
        Ok(entries)
    }

    pub fn read(&self, target: &Target) -> PluginResult<String> {
        let path = self.find(target, false)?;
        let size = std::fs::metadata(&path).map_err(|e| failed(&e))?.len();
        if size > MAX_READ_BYTES {
            return Err(PluginError::Storage(
                "the file is larger than 50 MB".to_string(),
            ));
        }
        Ok(BASE64.encode(std::fs::read(path).map_err(|e| failed(&e))?))
    }

    pub fn write(&self, target: &Target, body_b64: &str) -> PluginResult<()> {
        let contents = decode(body_b64)?;
        std::fs::write(self.find(target, true)?, contents).map_err(|e| failed(&e))
    }

    /// Deletes one file inside a picked folder. Never a folder, or the picked thing itself.
    pub fn remove(&self, target: &Target) -> PluginResult<()> {
        if target.path.is_empty() {
            return Err(bad("path"));
        }
        std::fs::remove_file(self.find(target, true)?).map_err(|e| failed(&e))
    }

    fn one_at_a_time(&self) -> PluginResult<tokio::sync::MutexGuard<'_, ()>> {
        self.asking.try_lock().map_err(|_| {
            PluginError::RequestFailed("the user is already being asked for a file".to_string())
        })
    }

    fn add(&self, new: Picked) -> PluginResult<Handle> {
        let mut picked = lock(&self.picked);
        // Picking the same thing again keeps its id, with whatever was asked for this time.
        let known = picked
            .iter()
            .find(|(_, old)| old.path == new.path)
            .map(|(id, _)| id.clone());
        let id = known.unwrap_or_else(|| {
            let mut bytes = [0; 12];
            rand::thread_rng().fill_bytes(&mut bytes);
            bytes.iter().map(|byte| format!("{byte:02x}")).collect()
        });
        let handle = handle(&id, &new);
        picked.insert(id, new);
        if let Some(parent) = self.saved_at.parent() {
            std::fs::create_dir_all(parent).map_err(|e| failed(&e))?;
        }
        atomic_write_json(&self.saved_at, &*picked).map_err(|e| failed(&e))?;
        Ok(handle)
    }

    /// The real path of `target`, once it's certain to be inside what the user picked.
    fn find(&self, target: &Target, write: bool) -> PluginResult<PathBuf> {
        let picked = lock(&self.picked)
            .get(&target.id)
            .cloned()
            .ok_or_else(|| PluginError::InvalidArgument("the user hasn't picked that".into()))?;
        if write && !picked.write {
            return Err(PluginError::PermissionDenied(
                "changing this file".to_string(),
            ));
        }
        if target.path.is_empty() {
            return Ok(picked.path);
        }
        if !picked.folder || !target.path.split('/').all(is_plain_name) {
            return Err(bad("path"));
        }
        let path = target
            .path
            .split('/')
            .fold(picked.path.clone(), |path, part| path.join(part));
        // The names are plain, but any of them could be a link to somewhere else. The parent is what's
        // resolved, because a file being created isn't there yet.
        let parent = path.parent().ok_or_else(|| bad("path"))?;
        let parent = std::fs::canonicalize(parent).map_err(|e| failed(&e))?;
        let is_link = std::fs::symlink_metadata(&path).is_ok_and(|about| about.is_symlink());
        if !parent.starts_with(&picked.path) || is_link {
            return Err(bad("path"));
        }
        Ok(path)
    }
}

fn dialog(
    app: &AppHandle,
    plugin: &str,
    what: &str,
) -> tauri_plugin_dialog::FileDialogBuilder<tauri::Wry> {
    // Always headed by the plugin's name, so it's clear who's asking.
    let mut dialog = app.dialog().file().set_title(format!("{plugin}: {what}"));
    if let Some(window) = app.get_webview_window("main") {
        dialog = dialog.set_parent(&window);
    }
    dialog
}

/// The app's own folder holds every plugin's data and the app's settings, so it can't be handed over,
/// on its own or as part of a bigger one.
fn refuse_own_data(app: &AppHandle, folder: &Path) -> PluginResult<()> {
    let own = crate::platform::plugins_dir(app)
        .ok()
        .and_then(|plugins| std::fs::canonicalize(plugins.parent()?).ok());
    if own.is_some_and(|own| own.starts_with(folder) || folder.starts_with(&own)) {
        return Err(PluginError::RequestFailed(
            "that folder has SGI's own files in it. Pick a different one".to_string(),
        ));
    }
    Ok(())
}

fn handle(id: &str, picked: &Picked) -> Handle {
    let name = picked.path.file_name().unwrap_or(picked.path.as_os_str());
    Handle {
        id: id.to_string(),
        name: name.to_string_lossy().into_owned(),
        folder: picked.folder,
        write: picked.write,
    }
}

/// One file or folder name, in any language, that means the same thing on every OS.
fn is_plain_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 255
        && name != "."
        && name != ".."
        && !name.ends_with(['.', ' '])
        && !name.chars().any(|c| {
            c.is_control() || matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|')
        })
        && !is_windows_device(name)
}

fn decode(body_b64: &str) -> PluginResult<Vec<u8>> {
    BASE64.decode(body_b64).map_err(|_| bad("contents"))
}

/// Without the path: the plugin isn't told where things are, and an error is no exception.
fn failed(e: &impl std::fmt::Display) -> PluginError {
    PluginError::Storage(e.to_string())
}

fn bad(what: &str) -> PluginError {
    PluginError::InvalidArgument(format!("invalid {what}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Folder {
        root: PathBuf,
        files: Files,
        id: String,
    }

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.root);
        }
    }

    /// A picked folder `inside`, next to a `secret.txt` that wasn't.
    fn folder(name: &str, write: bool) -> Folder {
        let root = std::env::temp_dir().join(format!("sgi-files-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(root.join("inside/deeper")).unwrap();
        std::fs::write(root.join("secret.txt"), "secret").unwrap();
        std::fs::write(root.join("inside/a.txt"), "hello").unwrap();
        let files = Files::open(root.join("saved.json"));
        let id = files
            .add(Picked {
                path: std::fs::canonicalize(root.join("inside")).unwrap(),
                folder: true,
                write,
            })
            .unwrap()
            .id;
        Folder { root, files, id }
    }

    fn at(folder: &Folder, path: &str) -> Target {
        Target {
            id: folder.id.clone(),
            path: path.to_string(),
        }
    }

    #[test]
    fn a_picked_folder_can_be_used_and_is_remembered() {
        let folder = folder("use", true);
        folder
            .files
            .write(&at(&folder, "deeper/ñame 1.txt"), &BASE64.encode("new"))
            .unwrap();
        assert_eq!(
            folder
                .files
                .read(&at(&folder, "deeper/ñame 1.txt"))
                .unwrap(),
            BASE64.encode("new")
        );
        assert_eq!(folder.files.list(&at(&folder, "")).unwrap().len(), 2);
        let again = Files::open(folder.root.join("saved.json"));
        assert_eq!(again.picked()[0].name, "inside");
        assert!(again.read(&at(&folder, "a.txt")).is_ok());
        folder.files.remove(&at(&folder, "a.txt")).unwrap();
        assert!(folder.files.read(&at(&folder, "a.txt")).is_err());
        folder.files.forget(&folder.id).unwrap();
        assert!(folder.files.list(&at(&folder, "")).is_err());
    }

    #[test]
    fn nothing_outside_the_folder_can_be_reached() {
        let folder = folder("outside", true);
        for path in [
            "../secret.txt",
            "deeper/../../secret.txt",
            "/etc/passwd",
            "C:/Windows/win.ini",
            "..\\secret.txt",
            "a.txt/",
            "./a.txt",
            "a.txt:stream",
            "nul",
            "deeper/CON.txt",
            "a.txt.",
        ] {
            assert!(
                folder.files.read(&at(&folder, path)).is_err(),
                "{path} was read"
            );
            assert!(
                folder.files.write(&at(&folder, path), "").is_err(),
                "{path} was written"
            );
        }
        let secret = std::fs::read_to_string(folder.root.join("secret.txt")).unwrap();
        assert_eq!(secret, "secret");
        assert!(folder.files.remove(&at(&folder, "")).is_err());
        assert!(folder.files.remove(&at(&folder, "deeper")).is_err());
    }

    #[test]
    fn a_folder_picked_for_reading_cant_be_changed() {
        let folder = folder("readonly", false);
        assert!(folder.files.read(&at(&folder, "a.txt")).is_ok());
        assert!(folder.files.write(&at(&folder, "a.txt"), "").is_err());
        assert!(folder.files.remove(&at(&folder, "a.txt")).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn a_link_out_of_the_folder_isnt_followed() {
        let folder = folder("link", true);
        std::os::unix::fs::symlink(&folder.root, folder.root.join("inside/out")).unwrap();
        let secret = folder.root.join("secret.txt");
        std::os::unix::fs::symlink(secret, folder.root.join("inside/file")).unwrap();
        assert!(folder.files.read(&at(&folder, "out/secret.txt")).is_err());
        assert!(folder.files.read(&at(&folder, "file")).is_err());
        assert!(folder.files.write(&at(&folder, "file"), "").is_err());
    }

    #[cfg(windows)]
    #[test]
    fn a_link_out_of_the_folder_isnt_followed() {
        let folder = folder("link", true);
        // A junction: the kind of link Windows lets anyone make.
        let made = std::process::Command::new("cmd")
            .args(["/C", "mklink", "/J"])
            .arg(folder.root.join("inside").join("out"))
            .arg(&folder.root)
            .output()
            .unwrap();
        assert!(made.status.success());
        assert!(folder.files.read(&at(&folder, "out/secret.txt")).is_err());
        assert!(folder.files.write(&at(&folder, "out/new.txt"), "").is_err());
        std::fs::remove_dir(folder.root.join("inside").join("out")).unwrap();
    }
}
