//! What a plugin may do. The user accepts the list when installing, and is asked again only for what
//! an update adds. Nothing is off limits outright - the exceptions (signing in or out, and sign-in
//! secrets) are enforced further down, in SteamUtility's `SteamMessagePolicy.cs`.

use std::fmt;
use std::str::FromStr;

use serde::{Deserialize, Deserializer, Serialize, Serializer};

use super::PluginError;

/// How the install prompt presents a permission.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum RiskLevel {
    Normal,
    /// Could cost the user items or money.
    Risky,
    /// Could cost the user their account.
    Dangerous,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub enum Permission {
    Notifications,
    Clipboard,
    /// Claim games through the shared idle list.
    Idle,
    /// See what the app's own features are doing, and stop them.
    Features,
    /// Start them too. Only signed for a plugin that needs it, since starting them on a schedule or
    /// by itself is what a paid feature does.
    FeaturesStart,
    /// Show a status on the user's Discord profile.
    DiscordStatus,
    /// Save secrets in the OS credential store.
    Secrets,
    /// Requests to one host, `*.host` for its subdomains, or `*` for anywhere.
    Net(String),
    /// Methods of one Steam service ("FriendMessages"), or `*` for all of them. For one of
    /// [`NORMAL_SERVICES`], only those that read.
    SteamService(String),
    /// The rest of one of those: adding friends, publishing, managing the family.
    SteamServiceWrite(String),
    /// Send and hear any other Steam message.
    SteamMessages,
    /// Talk to a game's own servers. Risky because that includes deleting and crafting its items.
    SteamGameServers,
    /// Read Steam's website as the signed-in user.
    SteamWebRead,
    /// Do anything on Steam's website as the signed-in user, including trading and selling.
    SteamWeb,
    /// Set up or remove the account's authenticator.
    SteamGuard,
}

/// Services where reading is harmless, so that part is presented as normal and changing things is a
/// permission of its own. Any service not listed here is presented as risky as a whole, so one Steam
/// adds later is never understated.
const NORMAL_SERVICES: [&str; 15] = [
    "Community",
    "FamilyGroups",
    "FriendsList",
    "GameNotifications",
    "Parties",
    "Player",
    "PublishedFile",
    "SteamNotification",
    "StoreBrowse",
    "StoreQuery",
    "UserGameActivity",
    "UserGameNotes",
    "UserNews",
    "UserReviews",
    "Video",
];

/// How the names of methods that only read begin. Anything else counts as changing something, so an
/// unusual name asks for too much rather than too little.
const READING: [&str; 13] = [
    "Are",
    "Can",
    "ClientGet",
    "Does",
    "Enumerate",
    "Find",
    "Get",
    "Has",
    "Is",
    "List",
    "Query",
    "Search",
    "View",
];

fn is_normal_service(service: &str) -> bool {
    NORMAL_SERVICES
        .iter()
        .any(|normal| normal.eq_ignore_ascii_case(service))
}

impl Permission {
    /// What calling one method of a Steam service needs. Steam ignores case in both names, so this
    /// does too.
    pub fn for_steam_method(service: &str, method: &str) -> Self {
        if service.eq_ignore_ascii_case("TwoFactor") {
            return Self::SteamGuard;
        }
        let reads = READING.iter().any(|start| {
            method
                .get(..start.len())
                .is_some_and(|begins| begins.eq_ignore_ascii_case(start))
        });
        if is_normal_service(service) && !reads {
            Self::SteamServiceWrite(service.to_string())
        } else {
            Self::SteamService(service.to_string())
        }
    }

    /// What sending or hearing one of Steam's older, numbered messages needs. The user's emoticons and
    /// stickers are part of what `Player` tells, but Steam only gives stickers this way:
    /// ClientGetEmoticonList (9330), which has nothing in it, and its answer (9331).
    pub fn for_steam_message(msg_type: u32) -> Self {
        match msg_type {
            9330 | 9331 => Self::SteamService("Player".to_string()),
            _ => Self::SteamMessages,
        }
    }

    pub fn risk(&self) -> RiskLevel {
        match self {
            Self::SteamGuard => RiskLevel::Dangerous,
            Self::SteamWeb
            | Self::SteamMessages
            | Self::SteamGameServers
            | Self::FeaturesStart
            | Self::SteamServiceWrite(_) => RiskLevel::Risky,
            Self::SteamService(service) if !is_normal_service(service) => RiskLevel::Risky,
            _ => RiskLevel::Normal,
        }
    }

    /// Whether holding `self` is enough to do what `needed` describes.
    fn covers(&self, needed: &Permission) -> bool {
        match (self, needed) {
            (Self::Net(granted), Self::Net(host)) => host_matches(granted, host),
            // Steam's own service names are matched without regard to case by SteamUtility.
            (Self::SteamService(granted), Self::SteamService(service)) => {
                granted == "*" || granted.eq_ignore_ascii_case(service)
            }
            (Self::SteamService(granted), Self::SteamServiceWrite(_)) => granted == "*",
            (Self::SteamServiceWrite(granted), Self::SteamServiceWrite(service))
            | (Self::SteamServiceWrite(granted), Self::SteamService(service)) => {
                granted.eq_ignore_ascii_case(service)
            }
            (Self::SteamWeb, Self::SteamWebRead) | (Self::FeaturesStart, Self::Features) => true,
            _ => self == needed,
        }
    }
}

/// `*` deliberately leaves out this computer and the local network: reaching a router or another
/// program's local server is a different thing to ask for, so it has to be named.
fn host_matches(granted: &str, host: &str) -> bool {
    let host = host.to_ascii_lowercase();
    // Also how the permission itself is compared when installing, where `host` can be a pattern.
    if granted == host {
        return !is_own_host(&host);
    }
    if is_own_host(&host) {
        return false;
    }
    if granted == "*" {
        return !is_local_host(&host);
    }
    match granted.strip_prefix("*.") {
        Some(parent) => host
            .strip_suffix(parent)
            .is_some_and(|rest| rest.ends_with('.') && rest.len() > 1),
        None => false,
    }
}

/// This project's own services, which know about the user's subscription. Nothing a plugin does needs
/// them, so no permission covers them.
fn is_own_host(host: &str) -> bool {
    let host = host.trim_end_matches('.');
    [
        "steamgameidler.com",
        "apibase.vercel.app",
        "leaderboard.cdn-steamgameidler.com",
    ]
    .iter()
    .any(|own| {
        host.strip_suffix(own)
            .is_some_and(|rest| rest.is_empty() || rest.ends_with('.'))
    })
}

pub fn is_local_host(host: &str) -> bool {
    let bare = host.trim_start_matches('[').trim_end_matches(']');
    if let Ok(ip) = bare.parse::<std::net::IpAddr>() {
        return is_local_ip(ip);
    }
    let bare = bare.trim_end_matches('.');
    // No dot means it can only be a name on this network.
    !bare.contains('.')
        || [".localhost", ".local", ".lan", ".internal", ".home.arpa"]
            .iter()
            .any(|suffix| bare.ends_with(suffix))
}

pub fn is_local_ip(ip: std::net::IpAddr) -> bool {
    match ip {
        std::net::IpAddr::V4(ip) => {
            ip.is_loopback()
                || ip.is_private()
                || ip.is_link_local()
                || ip.is_unspecified()
                || ip.is_broadcast()
                // Carrier-grade NAT, 100.64.0.0/10 - also what Tailscale-style networks use.
                || (ip.octets()[0] == 100 && (64..128).contains(&ip.octets()[1]))
        }
        std::net::IpAddr::V6(ip) => {
            if let Some(v4) = ip.to_ipv4_mapped() {
                return is_local_ip(v4.into());
            }
            ip.is_loopback()
                || ip.is_unspecified()
                || ip.is_unique_local()
                || ip.is_unicast_link_local()
        }
    }
}

fn is_valid_host(host: &str) -> bool {
    let name = host.strip_prefix("*.").unwrap_or(host);
    host == "*"
        || (!is_own_host(name)
            && !name.is_empty()
            && name.len() <= 253
            && !name.starts_with('.')
            && !name.ends_with('.')
            && !name.contains("..")
            && name
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'.' || b == b'-'))
}

impl fmt::Display for Permission {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Notifications => f.write_str("notifications"),
            Self::Clipboard => f.write_str("clipboard"),
            Self::Idle => f.write_str("idle"),
            Self::Features => f.write_str("features"),
            Self::FeaturesStart => f.write_str("features-start"),
            Self::DiscordStatus => f.write_str("discord-status"),
            Self::Secrets => f.write_str("secrets"),
            Self::Net(host) => write!(f, "net:{host}"),
            Self::SteamService(service) => write!(f, "steam:{service}"),
            Self::SteamServiceWrite(service) => write!(f, "steam:{service}:write"),
            Self::SteamMessages => f.write_str("steam-messages"),
            Self::SteamGameServers => f.write_str("steam-game-servers"),
            Self::SteamWebRead => f.write_str("steam-web-read"),
            Self::SteamWeb => f.write_str("steam-web"),
            Self::SteamGuard => f.write_str("steam-guard"),
        }
    }
}

impl FromStr for Permission {
    type Err = PluginError;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        let unknown = || PluginError::InvalidManifest(format!("unknown permission \"{value}\""));
        if let Some(host) = value.strip_prefix("net:") {
            return is_valid_host(host)
                .then(|| Self::Net(host.to_string()))
                .ok_or_else(unknown);
        }
        if let Some(service) = value.strip_prefix("steam:") {
            // Its harmful half needs its own, clearly named permission.
            if service.eq_ignore_ascii_case("TwoFactor") {
                return Err(PluginError::InvalidManifest(
                    "use the \"steam-guard\" permission for TwoFactor".to_string(),
                ));
            }
            if let Some(service) = service.strip_suffix(":write") {
                return if is_normal_service(service) {
                    Ok(Self::SteamServiceWrite(service.to_string()))
                } else {
                    Err(PluginError::InvalidManifest(format!(
                        "use \"steam:{service}\", which already includes changing things"
                    )))
                };
            }
            let valid = service == "*"
                || (!service.is_empty() && service.bytes().all(|b| b.is_ascii_alphanumeric()));
            return valid
                .then(|| Self::SteamService(service.to_string()))
                .ok_or_else(unknown);
        }
        Ok(match value {
            "notifications" => Self::Notifications,
            "clipboard" => Self::Clipboard,
            "idle" => Self::Idle,
            "features" => Self::Features,
            "features-start" => Self::FeaturesStart,
            "discord-status" => Self::DiscordStatus,
            "secrets" => Self::Secrets,
            "steam-messages" => Self::SteamMessages,
            "steam-game-servers" => Self::SteamGameServers,
            "steam-web-read" => Self::SteamWebRead,
            "steam-web" => Self::SteamWeb,
            "steam-guard" => Self::SteamGuard,
            _ => return Err(unknown()),
        })
    }
}

impl Serialize for Permission {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}

impl<'de> Deserialize<'de> for Permission {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        String::deserialize(deserializer)?
            .parse()
            .map_err(serde::de::Error::custom)
    }
}

/// The permissions one plugin was actually given.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Grants(Vec<Permission>);

impl Grants {
    pub fn new(permissions: Vec<Permission>) -> Self {
        Self(permissions)
    }

    pub fn iter(&self) -> impl Iterator<Item = &Permission> {
        self.0.iter()
    }

    pub fn allows(&self, needed: &Permission) -> bool {
        self.0.iter().any(|granted| granted.covers(needed))
    }

    pub fn require(&self, needed: Permission) -> Result<(), PluginError> {
        if self.allows(&needed) {
            Ok(())
        } else {
            Err(PluginError::PermissionDenied(needed.to_string()))
        }
    }

    /// For a numbered message: the permission for all of them is always enough.
    pub fn require_message(&self, needed: Permission) -> Result<(), PluginError> {
        if self.allows(&Permission::SteamMessages) {
            return Ok(());
        }
        self.require(needed)
    }

    /// The part of `requested` the user hasn't accepted yet - what an update has to ask for.
    pub fn missing(&self, requested: &[Permission]) -> Vec<Permission> {
        requested
            .iter()
            .filter(|permission| !self.allows(permission))
            .cloned()
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn grants(list: &[&str]) -> Grants {
        Grants::new(list.iter().map(|p| p.parse().unwrap()).collect())
    }

    fn net(host: &str) -> Permission {
        Permission::Net(host.to_string())
    }

    #[test]
    fn permissions_survive_a_round_trip() {
        for text in [
            "notifications",
            "features",
            "features-start",
            "discord-status",
            "net:api.example.com",
            "net:*.example.com",
            "net:*",
            "steam:FriendMessages",
            "steam:Player:write",
            "steam:*",
            "steam-web",
            "steam-guard",
        ] {
            assert_eq!(text.parse::<Permission>().unwrap().to_string(), text);
        }
    }

    #[test]
    fn malformed_permissions_are_refused() {
        for text in [
            "",
            "everything",
            "net:",
            "net:*.",
            "net:*example.com",
            "net:Example.com",
            "net:https://example.com",
            "net:example.com/path",
            "steam:",
            "steam:Friend Messages",
            "steam:twofactor",
            "steam:TwoFactor:write",
            "steam:Econ:write",
            "steam:*:write",
        ] {
            assert!(text.parse::<Permission>().is_err(), "{text:?} was accepted");
        }
    }

    #[test]
    fn stickers_need_only_the_player_service() {
        let needs = Permission::for_steam_message;
        let player = grants(&["steam:Player"]);
        assert!(player.require_message(needs(9330)).is_ok());
        assert!(player.require_message(needs(9331)).is_ok());
        assert!(player.require_message(needs(716)).is_err());
        let every = grants(&["steam-messages"]);
        assert!(every.require_message(needs(716)).is_ok());
        assert!(every.require_message(needs(9330)).is_ok());
    }

    #[test]
    fn what_a_plugin_asks_for_covers_itself() {
        // Installing compares the accepted list with the manifest's this way.
        for text in ["net:*", "net:*.example.com", "net:localhost", "steam:*"] {
            assert!(grants(&[text]).allows(&text.parse().unwrap()), "{text}");
        }
    }

    #[test]
    fn reading_a_normal_service_does_not_include_changing_it() {
        let needs = Permission::for_steam_method;
        let read = grants(&["steam:Player"]);
        assert!(read.allows(&needs("Player", "GetOwnedGames#1")));
        assert!(read.allows(&needs("Player", "ClientGetLastPlayedTimes#1")));
        assert!(!read.allows(&needs("Player", "RemoveFriend#1")));
        assert!(!read.allows(&needs("player", "removefriend#1")));
        assert!(
            !grants(&["steam:FamilyGroups"]).allows(&needs("FamilyGroups", "DeleteFamilyGroup#1"))
        );

        let write = grants(&["steam:Player:write"]);
        assert!(write.allows(&needs("Player", "RemoveFriend#1")));
        assert!(write.allows(&needs("Player", "GetOwnedGames#1")));
        assert!(!write.allows(&needs("FamilyGroups", "DeleteFamilyGroup#1")));
        assert_eq!(write.iter().next().unwrap().risk(), RiskLevel::Risky);

        assert!(grants(&["steam:*"]).allows(&needs("Player", "RemoveFriend#1")));
        // One that's risky as a whole has a single permission.
        assert!(grants(&["steam:Econ"]).allows(&needs("Econ", "DeclineTradeOffer#1")));
    }

    #[test]
    fn starting_features_includes_stopping_them_but_not_the_reverse() {
        assert!(grants(&["features-start"]).allows(&Permission::Features));
        assert!(!grants(&["features"]).allows(&Permission::FeaturesStart));
    }

    #[test]
    fn a_host_permission_covers_only_that_host() {
        let grants = grants(&["net:api.example.com"]);
        assert!(grants.allows(&net("API.example.com")));
        assert!(!grants.allows(&net("example.com")));
        assert!(!grants.allows(&net("evil-api.example.com")));
        assert!(!grants.allows(&net("api.example.com.evil.net")));
    }

    #[test]
    fn a_subdomain_wildcard_needs_a_real_subdomain() {
        let grants = grants(&["net:*.example.com"]);
        assert!(grants.allows(&net("a.example.com")));
        assert!(grants.allows(&net("a.b.example.com")));
        assert!(!grants.allows(&net("example.com")));
        assert!(!grants.allows(&net("badexample.com")));
        assert!(!grants.allows(&net(".example.com")));
    }

    #[test]
    fn internet_access_leaves_out_the_local_network() {
        let any = grants(&["net:*"]);
        assert!(any.allows(&net("example.com")));
        assert!(any.allows(&net("8.8.8.8")));
        for host in [
            "localhost",
            "127.0.0.1",
            "192.168.1.1",
            "10.0.0.5",
            "169.254.1.1",
            "100.100.1.1",
            "[::1]",
            "[::ffff:127.0.0.1]",
            "[fd00::1]",
            "router",
            "nas.local",
            "ipc.localhost",
        ] {
            assert!(!any.allows(&net(host)), "{host} was reachable");
        }
        assert!(grants(&["net:localhost"]).allows(&net("localhost")));
    }

    #[test]
    fn nothing_reaches_this_projects_own_services() {
        let any = grants(&["net:*", "net:*.vercel.app"]);
        assert!(any.allows(&net("someone.vercel.app")));
        for host in [
            "api.steamgameidler.com",
            "API.SteamGameIdler.com.",
            "steamgameidler.com",
            "apibase.vercel.app",
        ] {
            assert!(!any.allows(&net(host)), "{host} was reachable");
        }
        assert!("net:api.steamgameidler.com".parse::<Permission>().is_err());
        assert!("net:*.steamgameidler.com".parse::<Permission>().is_err());
    }

    #[test]
    fn website_access_includes_reading_but_not_the_other_way() {
        assert!(grants(&["steam-web"]).allows(&Permission::SteamWebRead));
        assert!(!grants(&["steam-web-read"]).allows(&Permission::SteamWeb));
    }

    #[test]
    fn full_steam_access_does_not_include_steam_guard() {
        let all = grants(&["steam:*", "steam-messages", "steam-web"]);
        assert!(all.allows(&Permission::SteamService("Chat".into())));
        assert!(!all.allows(&Permission::SteamGuard));
    }

    #[test]
    fn an_update_only_asks_for_what_is_new() {
        let held = grants(&["notifications", "net:*.example.com"]);
        let requested: Vec<Permission> = ["notifications", "net:a.example.com", "idle"]
            .iter()
            .map(|p| p.parse().unwrap())
            .collect();
        assert_eq!(held.missing(&requested), vec![Permission::Idle]);
    }

    #[test]
    fn unknown_services_are_presented_as_risky() {
        let risk = |text: &str| text.parse::<Permission>().unwrap().risk();
        assert_eq!(risk("steam:Player"), RiskLevel::Normal);
        assert_eq!(risk("steam:Econ"), RiskLevel::Risky);
        assert_eq!(risk("steam:SomethingNew"), RiskLevel::Risky);
        assert_eq!(risk("steam:*"), RiskLevel::Risky);
        assert_eq!(risk("steam-game-servers"), RiskLevel::Risky);
        assert_eq!(risk("steam-guard"), RiskLevel::Dangerous);
    }
}
