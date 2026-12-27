//! The `.sgi` file a plugin is shared as.
//!
//! It's a zip holding two entries: `plugin.zip` (the plugin's own files) and `plugin.zip.sig` (its
//! signature). Signing the inner archive as plain bytes means the signature is checked before a
//! single byte of it is interpreted.
//!
//! Installing keeps that file as it is, and it's opened and checked again every time it's loaded. The
//! contents are never unpacked to disk, where they could be edited after the check.
//!
//! **Release builds only accept signed plugins.** Signing is what "reviewed" means: the key is held
//! by the project owner, and each release is signed after its source has been read. Unsigned plugins
//! work in development builds alone, decided at compile time so there's no setting to flip.

use std::io::{Cursor, Read};

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;

use super::frame::content_type;
use super::manifest::{is_safe_path, Icon, Manifest, MANIFEST_FILE};
use super::{PluginError, PluginResult};

pub const PAYLOAD_ENTRY: &str = "plugin.zip";
const SIGNATURE_ENTRY: &str = "plugin.zip.sig";

/// Limits on what gets unpacked, so a tiny file can't fill the memory.
pub const MAX_PACKAGE_BYTES: u64 = 50 * 1024 * 1024;
pub const MAX_UNPACKED_BYTES: u64 = 100 * 1024 * 1024;
pub const MAX_FILES: usize = 2000;

/// The public half of the plugin signing key. Separate from the updater's key on purpose: a leak of
/// one must not let anyone sign the other. Never change it: versions of the app already installed
/// would refuse every plugin signed with a new one.
const SIGNING_PUBLIC_KEY: &str = "RWRskHHjwitNNrVX3FipUcZGsaCHIKxlWIeG9y3k8mhQgikqP1xuiZde";

pub const ALLOW_UNSIGNED: bool = cfg!(debug_assertions);

pub struct Package {
    pub manifest: Manifest,
    pub signed: bool,
    files: Vec<(String, Vec<u8>)>,
}

impl Package {
    pub fn open(bytes: &[u8]) -> PluginResult<Self> {
        Self::open_with(bytes, SIGNING_PUBLIC_KEY, ALLOW_UNSIGNED)
    }

    fn open_with(bytes: &[u8], public_key: &str, allow_unsigned: bool) -> PluginResult<Self> {
        if bytes.len() as u64 > MAX_PACKAGE_BYTES {
            return Err(invalid("the file is larger than 50 MB"));
        }
        let mut outer = read_zip(bytes)?;
        let mut take = |name: &str| {
            outer
                .iter()
                .position(|(entry, _)| entry == name)
                .map(|index| outer.swap_remove(index).1)
        };
        let payload = take(PAYLOAD_ENTRY).ok_or_else(|| invalid("this isn't a plugin file"))?;
        let signature = take(SIGNATURE_ENTRY);

        let signed = signature.is_some_and(|signature| verify(&payload, &signature, public_key));
        if !signed && !allow_unsigned {
            return Err(PluginError::NotSigned);
        }

        let files = read_zip(&payload)?;
        let manifest = files
            .iter()
            .find(|(name, _)| name == MANIFEST_FILE)
            .ok_or_else(|| invalid("manifest.json is missing"))
            .and_then(|(_, json)| Manifest::parse(json))?;
        manifest.check_app_version(env!("CARGO_PKG_VERSION"))?;
        if let Some(missing) = manifest
            .files()
            .into_iter()
            .find(|file| !files.iter().any(|(name, _)| name == file))
        {
            return Err(invalid(&format!("{missing} is missing")));
        }
        Ok(Self {
            manifest,
            signed,
            files,
        })
    }

    pub fn icon_url(&self) -> String {
        let file = match &self.manifest.icon {
            Icon::Symbol { symbol, .. } => symbol,
            Icon::Image { image } => image,
        };
        let picture = self.file(file).unwrap_or_default();
        format!(
            "data:{};base64,{}",
            content_type(file),
            BASE64.encode(picture)
        )
    }

    pub fn file(&self, name: &str) -> Option<&[u8]> {
        self.files
            .iter()
            .find(|(file, _)| file == name)
            .map(|(_, contents)| contents.as_slice())
    }
}

/// Whether the project owner signed these bytes. Also used for the list of approved plugins.
pub fn is_signed(payload: &[u8], signature: &[u8]) -> bool {
    verify(payload, signature, SIGNING_PUBLIC_KEY)
}

fn verify(payload: &[u8], signature: &[u8], public_key: &str) -> bool {
    let Ok(signature) = std::str::from_utf8(signature) else {
        return false;
    };
    let (Ok(key), Ok(signature)) = (
        minisign_verify::PublicKey::from_base64(public_key.trim()),
        minisign_verify::Signature::decode(signature),
    ) else {
        return false;
    };
    key.verify(payload, &signature, false).is_ok()
}

fn read_zip(bytes: &[u8]) -> PluginResult<Vec<(String, Vec<u8>)>> {
    let mut archive =
        zip::ZipArchive::new(Cursor::new(bytes)).map_err(|e| invalid(&e.to_string()))?;
    if archive.len() > MAX_FILES {
        return Err(invalid("it has too many files"));
    }
    let mut files: Vec<(String, Vec<u8>)> = Vec::new();
    let mut remaining = MAX_UNPACKED_BYTES;
    for index in 0..archive.len() {
        let entry = archive
            .by_index(index)
            .map_err(|e| invalid(&e.to_string()))?;
        if entry.is_dir() {
            continue;
        }
        let name = entry
            .name()
            .map_err(|e| invalid(&e.to_string()))?
            .into_owned();
        // Compared without case, because Windows and macOS would write both to one file.
        let duplicate = files
            .iter()
            .any(|(other, _)| other.eq_ignore_ascii_case(&name));
        if entry.is_symlink() || !is_safe_path(&name) || duplicate {
            return Err(invalid(&format!("\"{name}\" isn't an allowed file name")));
        }
        // Counts what really comes out rather than trusting the size the zip claims.
        let mut contents = Vec::new();
        entry
            .take(remaining + 1)
            .read_to_end(&mut contents)
            .map_err(|e| invalid(&e.to_string()))?;
        remaining = remaining
            .checked_sub(contents.len() as u64)
            .ok_or_else(|| invalid("it unpacks to more than 100 MB"))?;
        files.push((name, contents));
    }
    Ok(files)
}

fn invalid(problem: &str) -> PluginError {
    PluginError::InvalidPackage(problem.to_string())
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;
    use std::io::Write;

    // A throwaway pair made for these tests, with the signature of `SIGNED_PAYLOAD`.
    const TEST_KEY: &str = include_str!("testdata/test.pub");
    const SIGNED_PAYLOAD: &[u8] = include_bytes!("testdata/payload.zip");
    const SIGNATURE: &[u8] = include_bytes!("testdata/payload.zip.sig");

    #[test]
    fn the_built_in_key_can_be_read() {
        assert!(minisign_verify::PublicKey::from_base64(SIGNING_PUBLIC_KEY).is_ok());
    }

    pub fn zip_of(files: &[(&str, &[u8])]) -> Vec<u8> {
        let mut writer = zip::ZipWriter::new(Cursor::new(Vec::new()));
        for (name, contents) in files {
            writer
                .start_file(*name, zip::write::SimpleFileOptions::default())
                .unwrap();
            writer.write_all(contents).unwrap();
        }
        writer.finish().unwrap().into_inner()
    }

    fn plugin_zip(extra: &[(&str, &[u8])]) -> Vec<u8> {
        let manifest = crate::plugins::manifest::tests::valid().to_string();
        let mut files: Vec<(&str, &[u8])> = vec![
            (MANIFEST_FILE, manifest.as_bytes()),
            ("icon.svg", b"<svg/>"),
            ("background.js", b""),
            ("ui/index.html", b"hi"),
        ];
        files.extend_from_slice(extra);
        zip_of(&files)
    }

    fn unsigned(payload: &[u8]) -> Vec<u8> {
        zip_of(&[(PAYLOAD_ENTRY, payload)])
    }

    #[test]
    fn unsigned_plugins_only_open_where_allowed() {
        let file = unsigned(&plugin_zip(&[]));
        assert!(!Package::open_with(&file, TEST_KEY, true).unwrap().signed);
        assert!(matches!(
            Package::open_with(&file, TEST_KEY, false),
            Err(PluginError::NotSigned)
        ));
    }

    #[test]
    fn a_signed_plugin_opens_and_a_changed_one_does_not() {
        let good = zip_of(&[
            (PAYLOAD_ENTRY, SIGNED_PAYLOAD),
            (SIGNATURE_ENTRY, SIGNATURE),
        ]);
        assert!(Package::open_with(&good, TEST_KEY, false).unwrap().signed);
        // Well signed, but by someone else.
        assert!(Package::open_with(&good, SIGNING_PUBLIC_KEY, false).is_err());

        let swapped = plugin_zip(&[("extra.js", b"evil")]);
        let bad = zip_of(&[(PAYLOAD_ENTRY, &swapped), (SIGNATURE_ENTRY, SIGNATURE)]);
        assert!(matches!(
            Package::open_with(&bad, TEST_KEY, false),
            Err(PluginError::NotSigned)
        ));
    }

    #[test]
    fn files_that_would_land_outside_are_refused() {
        for name in [
            "../evil.js",
            "/evil.js",
            "a/../../evil.js",
            "C:\\evil.js",
            "ICON.svg",
        ] {
            let file = unsigned(&plugin_zip(&[(name, b"x")]));
            assert!(
                Package::open_with(&file, TEST_KEY, true).is_err(),
                "{name} was accepted"
            );
        }
    }

    #[test]
    fn a_file_the_manifest_needs_must_be_there() {
        let manifest = crate::plugins::manifest::tests::valid().to_string();
        let file = unsigned(&zip_of(&[(MANIFEST_FILE, manifest.as_bytes())]));
        assert!(Package::open_with(&file, TEST_KEY, true).is_err());
    }

    #[test]
    fn a_zip_bomb_is_refused() {
        let zeros = vec![0u8; MAX_UNPACKED_BYTES as usize + 1];
        let file = unsigned(&plugin_zip(&[("big.bin", &zeros)]));
        assert!((file.len() as u64) < MAX_PACKAGE_BYTES);
        assert!(Package::open_with(&file, TEST_KEY, true).is_err());
    }
}
