//! `manifest.json`, the file that describes a plugin. Everything in it is written by the plugin's
//! developer, so [`Manifest::parse`] checks all of it before anything else in the app reads it.
//!
//! Unknown fields are ignored, so a plugin using one added later still opens on this version.

use std::collections::{BTreeMap, HashSet};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::discord::is_application_id;
use super::permissions::Permission;
use super::{PluginError, PluginResult};

pub const MANIFEST_FILE: &str = "manifest.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    pub id: String,
    pub name: String,
    pub version: String,
    pub author: String,
    pub description: String,
    /// Where the code can be read.
    #[serde(default)]
    pub source: Option<String>,
    /// The oldest app version it works on.
    #[serde(default)]
    pub min_app_version: Option<String>,
    #[serde(default)]
    pub scope: Scope,
    /// The PRO plan it needs, for the project's own plugins that are part of one.
    #[serde(default)]
    pub pro: Option<ProTier>,
    pub icon: Icon,
    /// The background script.
    #[serde(default)]
    pub background: Option<String>,
    #[serde(default)]
    pub pages: Vec<Page>,
    /// Settings the app draws itself.
    #[serde(default)]
    pub settings: Vec<Setting>,
    /// A settings page of the plugin's own, instead of `settings`.
    #[serde(default)]
    pub settings_page: Option<String>,
    #[serde(default)]
    pub permissions: Vec<Permission>,
    /// The developer's own Discord application, which gives a status its name and pictures. Here rather
    /// than in the code so it's seen in review and can't change without an update.
    #[serde(default)]
    pub discord_app_id: Option<String>,
    /// What the app shows of the plugin in other languages, by language code (`de-DE`, or `de` for all
    /// of them). The app's page picks one - see `translateManifest.ts`.
    #[serde(default)]
    pub translations: BTreeMap<String, Translation>,
}

/// Anything left out stays as the manifest has it.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Translation {
    /// The manifest's own is shown on the plugin's details page too, so people can still tell which it is.
    pub name: Option<String>,
    pub description: Option<String>,
    /// Titles, by page id.
    pub pages: BTreeMap<String, String>,
    /// By setting key.
    pub settings: BTreeMap<String, SettingTranslation>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SettingTranslation {
    pub title: Option<String>,
    pub description: Option<String>,
    /// Labels, by the option's value.
    pub options: BTreeMap<String, String>,
}

/// Whether the plugin runs once per signed-in account (each copy only ever sees its own account), or
/// once for the whole app with no account at all.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Scope {
    #[default]
    Account,
    App,
}

/// The PRO plans, lowest first, so a higher one includes the ones before it.
///
/// A plan that isn't here makes the whole manifest invalid, so an app that doesn't know it refuses the
/// plugin rather than running it for everyone.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ProTier {
    Casual,
    Gamer,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Icon {
    /// A one-colour SVG drawn on a coloured tile, and on its own in the sidebar.
    Symbol {
        symbol: String,
        color: String,
    },
    Image {
        image: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Page {
    pub id: String,
    pub title: String,
    pub file: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Setting {
    pub key: String,
    pub title: String,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(flatten)]
    pub control: SettingControl,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "type")]
pub enum SettingControl {
    Switch {
        default: bool,
    },
    Text {
        default: String,
    },
    Number {
        default: f64,
        #[serde(default)]
        min: Option<f64>,
        #[serde(default)]
        max: Option<f64>,
    },
    Select {
        default: String,
        options: Vec<SelectOption>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SelectOption {
    pub value: String,
    pub label: String,
}

impl Setting {
    pub fn default_value(&self) -> Value {
        match &self.control {
            SettingControl::Switch { default } => (*default).into(),
            SettingControl::Number { default, .. } => (*default).into(),
            SettingControl::Text { default } | SettingControl::Select { default, .. } => {
                default.clone().into()
            }
        }
    }

    /// Whether `value` is something this setting's control could have produced. Also what makes a
    /// saved value safe to keep after an update changed the setting.
    pub fn accepts(&self, value: &Value) -> bool {
        match &self.control {
            SettingControl::Switch { .. } => value.is_boolean(),
            SettingControl::Text { .. } => value.is_string(),
            SettingControl::Number { min, max, .. } => value.as_f64().is_some_and(|number| {
                min.is_none_or(|min| number >= min) && max.is_none_or(|max| number <= max)
            }),
            SettingControl::Select { options, .. } => value
                .as_str()
                .is_some_and(|value| options.iter().any(|option| option.value == value)),
        }
    }
}

impl Manifest {
    pub fn parse(json: &[u8]) -> PluginResult<Self> {
        let manifest: Self = serde_json::from_slice(json)
            .map_err(|e| PluginError::InvalidManifest(e.to_string()))?;
        manifest.validate()?;
        Ok(manifest)
    }

    /// Refuses a plugin made for a newer app than this one, rather than letting it start and fail at
    /// the first thing that's missing.
    pub fn check_app_version(&self, app_version: &str) -> PluginResult<()> {
        match self.min_app_version.as_deref() {
            Some(needed) if !is_new_enough(app_version, Some(needed)) => {
                Err(PluginError::NeedsNewerApp(needed.to_string()))
            }
            _ => Ok(()),
        }
    }

    /// What it's called in this language (`de-DE`). For what's shown outside the app's own page, which
    /// picks its texts itself - see `translateManifest.ts`.
    pub fn name_in(&self, language: &str) -> &str {
        let anywhere = language.split('-').next().unwrap_or_default();
        self.translations
            .get(language)
            .or_else(|| self.translations.get(anywhere))
            .and_then(|translation| translation.name.as_deref())
            .unwrap_or(&self.name)
    }

    /// Whether somebody with this plan may use it.
    pub fn is_included_in(&self, tier: Option<ProTier>) -> bool {
        // `None` is less than every plan.
        tier >= self.pro
    }

    /// Every file the manifest points at. [`super::package`] checks they're really in the package.
    pub fn files(&self) -> Vec<&str> {
        let icon = match &self.icon {
            Icon::Symbol { symbol, .. } => symbol,
            Icon::Image { image } => image,
        };
        std::iter::once(icon)
            .chain(&self.background)
            .chain(&self.settings_page)
            .chain(self.pages.iter().map(|page| &page.file))
            .map(String::as_str)
            .collect()
    }

    fn validate(&self) -> PluginResult<()> {
        let check = |ok: bool, problem: &str| {
            ok.then_some(())
                .ok_or_else(|| PluginError::InvalidManifest(problem.to_string()))
        };

        // Used as a folder name and as a web address host, on every OS.
        check(
            is_id(&self.id),
            "id must be 3-40 of a-z, 0-9 and single dashes",
        )?;
        check(is_label(&self.name, 40), "name must be 1-40 characters")?;
        check(is_label(&self.author, 60), "author must be 1-60 characters")?;
        check(
            is_label(&self.description, 300),
            "description must be 1-300 characters",
        )?;
        check(
            semver::Version::parse(&self.version).is_ok(),
            "version must look like 1.2.3",
        )?;
        check(
            self.min_app_version
                .as_ref()
                .is_none_or(|version| semver::Version::parse(version).is_ok()),
            "minAppVersion must look like 1.2.3",
        )?;
        check(
            self.source
                .as_ref()
                .is_none_or(|source| source.starts_with("https://")),
            "source must be an https link",
        )?;
        if let Icon::Symbol { color, .. } = &self.icon {
            check(is_hex_color(color), "icon color must look like #1a2b3c")?;
        }
        check(
            self.background.is_some() || !self.pages.is_empty(),
            "a plugin needs a background script or a page",
        )?;
        check(
            self.settings.is_empty() || self.settings_page.is_none(),
            "use either settings or settingsPage, not both",
        )?;
        check(self.pages.len() <= 8, "a plugin can have up to 8 pages")?;

        check(
            self.discord_app_id.as_deref().is_none_or(is_application_id),
            "discordAppId must be a Discord application's id, as text",
        )?;

        let mut page_ids = HashSet::new();
        for page in &self.pages {
            // "settings" is the app's own tab.
            check(
                is_id(&page.id) && page.id != "settings" && page_ids.insert(&page.id),
                "page ids must be unique, 3-40 of a-z, 0-9 and dashes, and not \"settings\"",
            )?;
            check(
                is_label(&page.title, 24),
                "page titles must be 1-24 characters",
            )?;
        }

        let mut keys = HashSet::new();
        for setting in &self.settings {
            check(
                !setting.key.is_empty() && setting.key.len() <= 60 && keys.insert(&setting.key),
                "setting keys must be unique and 1-60 characters",
            )?;
            check(
                is_label(&setting.title, 80),
                "setting titles must be 1-80 characters",
            )?;
            check(
                setting.accepts(&setting.default_value()),
                "every setting's default must be one of its allowed values",
            )?;
        }

        // The same limits as the text they stand in for.
        for translation in self.translations.values() {
            let titles = translation.settings.values();
            check(
                translation
                    .name
                    .as_ref()
                    .is_none_or(|text| is_label(text, 40))
                    && translation
                        .description
                        .as_ref()
                        .is_none_or(|text| is_label(text, 300))
                    && translation.pages.values().all(|text| is_label(text, 24))
                    && titles
                        .filter_map(|setting| setting.title.as_ref())
                        .all(|text| is_label(text, 80)),
                "translations have the same limits as the text they replace",
            )?;
        }

        for file in self.files() {
            check(
                is_safe_path(file),
                "files must be plain paths inside the plugin",
            )?;
        }
        Ok(())
    }
}

pub fn is_new_enough(app_version: &str, needed: Option<&str>) -> bool {
    let parse = |version: &str| semver::Version::parse(version).ok();
    needed.is_none_or(|needed| parse(app_version) >= parse(needed))
}

fn is_id(value: &str) -> bool {
    (3..=40).contains(&value.len())
        && !value.starts_with('-')
        && !value.ends_with('-')
        && !value.contains("--")
        && value
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

/// Shown next to the app's own text, so control characters (which include the ones that reverse text
/// direction, used to disguise a name) are refused.
fn is_label(value: &str, max: usize) -> bool {
    let direction_mark = |c: char| matches!(c, '\u{200e}' | '\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}');
    !value.trim().is_empty()
        && value.chars().count() <= max
        && !value.chars().any(|c| c.is_control() || direction_mark(c))
}

fn is_hex_color(value: &str) -> bool {
    value
        .strip_prefix('#')
        .is_some_and(|hex| hex.len() == 6 && hex.bytes().all(|b| b.is_ascii_hexdigit()))
}

/// A relative path that means the same file on every OS. Deliberately narrow: it rules out `..`,
/// absolute paths, drive letters, alternate data streams and names Windows would change.
pub fn is_safe_path(path: &str) -> bool {
    !path.is_empty()
        && path.len() <= 200
        && path.split('/').all(|part| {
            !part.is_empty()
                && !part.starts_with('.')
                && !part.ends_with('.')
                && part
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_'))
                && !is_windows_device(part)
        })
}

/// `con`, `nul.txt` and so on open a device on Windows, whatever folder they're in.
pub fn is_windows_device(part: &str) -> bool {
    let stem = part.split('.').next().unwrap_or(part).to_ascii_lowercase();
    matches!(stem.as_str(), "con" | "prn" | "aux" | "nul")
        || (stem.len() == 4
            && (stem.starts_with("com") || stem.starts_with("lpt"))
            && stem.as_bytes()[3].is_ascii_digit())
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;
    use serde_json::json;

    pub fn valid() -> Value {
        json!({
            "id": "steam-chat",
            "name": "Steam Chat",
            "version": "1.0.0",
            "author": "Someone",
            "description": "Chat with friends.",
            "icon": { "symbol": "icon.svg", "color": "#2f6fc4" },
            "background": "background.js",
            "pages": [{ "id": "chats", "title": "Chats", "file": "ui/index.html" }],
            "settings": [
                { "key": "reply", "title": "Auto-reply", "type": "switch", "default": true },
                { "key": "wait", "title": "Wait", "type": "number", "default": 5, "min": 1 },
            ],
            "permissions": ["steam:FriendMessages"],
        })
    }

    fn parse_with(field: &str, value: Value) -> PluginResult<Manifest> {
        let mut manifest = valid();
        manifest[field] = value;
        Manifest::parse(manifest.to_string().as_bytes())
    }

    #[test]
    fn a_complete_manifest_is_accepted() {
        let manifest = Manifest::parse(valid().to_string().as_bytes()).unwrap();
        assert_eq!(manifest.scope, Scope::Account);
        assert_eq!(
            manifest.files(),
            ["icon.svg", "background.js", "ui/index.html"]
        );
    }

    #[test]
    fn a_plan_includes_the_ones_below_it() {
        let plugin = |pro: Value| parse_with("pro", pro).unwrap();
        let [everyone, casual, gamer] = [json!(null), json!("casual"), json!("gamer")].map(plugin);
        for (tier, included) in [
            (None, [true, false, false]),
            (Some(ProTier::Casual), [true, true, false]),
            (Some(ProTier::Gamer), [true, true, true]),
        ] {
            let found = [&everyone, &casual, &gamer].map(|plugin| plugin.is_included_in(tier));
            assert_eq!(found, included, "{tier:?}");
        }
    }

    #[test]
    fn bad_fields_are_refused() {
        for (field, value) in [
            // A plan this version doesn't know, so it can't tell who may use it.
            ("pro", json!("platinum")),
            ("pro", json!(true)),
            ("id", json!("../evil")),
            ("id", json!("Steam-Chat")),
            ("id", json!("a--b")),
            ("name", json!("  ")),
            ("name", json!("evil\u{202e}txt")),
            ("version", json!("1.0")),
            ("source", json!("javascript:alert(1)")),
            ("icon", json!({ "symbol": "icon.svg", "color": "red;}" })),
            ("background", json!("../../app.js")),
            ("permissions", json!(["everything"])),
            ("discordAppId", json!("my app")),
            ("discordAppId", json!(123_456_789_012_345_678_u64)),
            (
                "pages",
                json!([{ "id": "settings", "title": "S", "file": "a.html" }]),
            ),
            ("settingsPage", json!("ui/settings.html")),
            (
                "translations",
                json!({ "de": { "name": "evil\u{202e}txt" } }),
            ),
            (
                "translations",
                json!({ "de": { "pages": { "chats": "x".repeat(25) } } }),
            ),
        ] {
            assert!(
                parse_with(field, value.clone()).is_err(),
                "{field}: {value} was accepted"
            );
        }
    }

    #[test]
    fn a_discord_status_can_be_left_to_the_users_own_application() {
        let manifest = parse_with("permissions", json!(["discord-status"])).unwrap();
        assert!(manifest.discord_app_id.is_none());
    }

    #[test]
    fn translations_can_leave_things_out() {
        let german = json!({ "de": { "settings": { "reply": { "title": "Antworten" } } } });
        let manifest = parse_with("translations", german).unwrap();
        let setting = &manifest.translations["de"].settings["reply"];
        assert_eq!(setting.title.as_deref(), Some("Antworten"));
        assert!(manifest.translations["de"].description.is_none());
    }

    #[test]
    fn a_name_can_be_translated() {
        let names = json!({ "de": { "name": "Chat" }, "fr-FR": { "description": "Chat." } });
        let manifest = parse_with("translations", names).unwrap();
        assert_eq!(manifest.name_in("de-DE"), "Chat");
        assert_eq!(manifest.name_in("fr-FR"), manifest.name);
        assert_eq!(manifest.name_in("en-US"), manifest.name);
    }

    #[test]
    fn paths_that_leave_the_plugin_are_refused() {
        for path in [
            "",
            "/etc/passwd",
            "a/../b",
            "..",
            "a//b",
            "a/",
            "C:/x",
            "a\\b",
            "a:b",
            ".hidden",
            "nul",
            "ui/CON.html",
            "com1.js",
            "name.",
            "a b",
        ] {
            assert!(!is_safe_path(path), "{path:?} was accepted");
        }
        assert!(is_safe_path("ui/assets/index-Ab_1.js"));
    }

    #[test]
    fn a_plugin_for_a_newer_app_is_refused() {
        let plugin = |needed: Value| parse_with("minAppVersion", needed).unwrap();
        for (needed, app, works) in [
            (json!("6.10.0"), "6.9.0", false),
            (json!("6.10.0"), "6.10.0", true),
            (json!("6.9.0"), "6.10.0", true),
            (json!(null), "1.0.0", true),
        ] {
            assert_eq!(plugin(needed).check_app_version(app).is_ok(), works);
        }
    }

    #[test]
    fn a_setting_only_takes_its_own_kind_of_value() {
        let manifest = Manifest::parse(valid().to_string().as_bytes()).unwrap();
        assert!(manifest.settings[0].accepts(&json!(false)));
        assert!(!manifest.settings[0].accepts(&json!("yes")));
        assert!(manifest.settings[1].accepts(&json!(9)));
        assert!(!manifest.settings[1].accepts(&json!(0)));
    }
}
