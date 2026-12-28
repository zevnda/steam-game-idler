//! Steam gems: what the account's items are worth in gems, turning them in, and packing gems into sacks.
//!
//! The requests are the ones Steam's own inventory page sends (its `badges.js` and `economy_v2.js`), over
//! the same Steam Community session as the rest of `inventory`, so it works in both sign-in modes.
//!
//! - **What there is** ([`fetch`]): the whole inventory, including what can't be sold, which
//!   [`super::scraper::fetch_inventory_items`] leaves out. Steam puts a `GetGooValue(...)` link on every
//!   item that can be turned in, and [`parse_gem_link`] takes from it what the value depends on.
//! - **Values** ([`values`]): a public lookup, one at a time, remembered on disk for a week. Every card of a
//!   game is worth the same, so a big inventory needs about one lookup per game. The frontend asks for a few
//!   at a time and fills them in as they arrive.
//! - **Turning in** ([`turn_in`]): permanent, so an item only counts when Steam says so. Each request
//!   carries the value the user saw (`goo_value_expected`), like Steam's own button.
//! - **Sacks** ([`exchange`]): 1,000 gems into a sack or back. Checks the inventory again first.
//!
//! Turning in several at once is Gamer, gated in the frontend like "Craft all": one item is this same
//! command with a single entry.

use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::future::Future;
use std::path::PathBuf;
use std::sync::{LazyLock, Mutex, PoisonError};
use std::time::Duration;

use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::AppHandle;

use crate::error::{AppError, AppResult};
use crate::fs_utils::atomic_write_json;
use crate::history::{self, Counts};
use crate::platform;
use crate::steam_community::session::is_session_revoked;
use crate::steam_community::{cookie_header, steam_client, SteamCookies};

use super::runs::{emit_progress, send_with_retry, NoAnswer, Run, Runs, Sent};
use super::scraper;

pub const GEM_RUN_PROGRESS_EVENT: &str = "gem-run-progress";

/// Gems in a sack.
const SACK_SIZE: u64 = 1_000;
const GEMS_HASH_NAME: &str = "753-Gems";
const SACK_HASH_NAME: &str = "753-Sack of Gems";

/// Pause between two items. Steam publishes no limit for this.
const TURN_IN_DELAY: Duration = Duration::from_secs(1);
/// Pause between two value lookups.
const LOOKUP_DELAY: Duration = Duration::from_millis(250);

const VALUES_FILE: &str = "gem_values.json";
const VALUES_KEPT_SECS: i64 = 7 * 24 * 60 * 60;

static RUNS: LazyLock<Runs> = LazyLock::new(Runs::default);
/// Held while the values file is read, changed and written back.
static VALUES_FILE_LOCK: Mutex<()> = Mutex::new(());

/// What an item's gem value depends on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ValueKey {
    pub app_id: u32,
    /// Steam's number for the item within its game's set, not one of the `item_class_N` classes.
    pub item_type: u32,
    pub foil: bool,
}

/// Identical items, which Steam lists as one kind with several copies.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GemItem {
    pub id: String,
    pub name: String,
    pub app_name: String,
    pub image: String,
    pub market_hash_name: String,
    /// The `item_class_N` tag, as on `InventoryItem`.
    pub item_type: String,
    pub is_marketable: bool,
    pub value_key: ValueKey,
    pub asset_ids: Vec<String>,
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GemInventory {
    pub items: Vec<GemItem>,
    pub gems: u64,
    pub sacks: u64,
    /// Gems that can and can't be traded are separate stacks, and a sack is made from one of them, so this
    /// can be less than `gems / 1000`.
    pub packable_sacks: u64,
}

#[derive(Debug, Default, Clone, PartialEq, Eq)]
struct Stack {
    asset_id: String,
    amount: u64,
}

#[derive(Debug, Default)]
struct Stacks {
    gems: Vec<Stack>,
    sacks: Vec<Stack>,
}

/// The game and the kind of item from the link behind "Turn into Gems...":
/// `javascript:GetGooValue( '%contextid%', '%assetid%', 385200, 3, 0 )`.
fn parse_gem_link(description: &Value) -> Option<ValueKey> {
    static LINK: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"GetGooValue\([^,]*,[^,]*,\s*'?(\d+)'?\s*,\s*'?(\d+)'?\s*,\s*'?(\d+)'?")
            .expect("valid regex")
    });
    description
        .get("owner_actions")?
        .as_array()?
        .iter()
        .find_map(|action| {
            let link = LINK.captures(action.get("link")?.as_str()?)?;
            Some(ValueKey {
                app_id: link[1].parse().ok()?,
                item_type: link[2].parse().ok()?,
                foil: &link[3] == "1",
            })
        })
}

fn text<'a>(description: &'a Value, key: &str) -> &'a str {
    description.get(key).and_then(Value::as_str).unwrap_or("")
}

fn sort_inventory(assets: &[Value], descriptions: &[Value]) -> (Vec<GemItem>, Stacks) {
    let copies = scraper::asset_quantities(assets);
    let mut items = Vec::new();
    let mut stacks = Stacks::default();
    for description in descriptions {
        let id = format!(
            "{}_{}",
            text(description, "classid"),
            text(description, "instanceid")
        );
        let Some(copies) = copies.get(&id) else {
            continue;
        };
        let market_hash_name = text(description, "market_hash_name");
        let stack = match market_hash_name {
            GEMS_HASH_NAME => Some(&mut stacks.gems),
            SACK_HASH_NAME => Some(&mut stacks.sacks),
            _ => None,
        };
        if let Some(stack) = stack {
            stack.extend(copies.iter().map(|(asset_id, amount)| Stack {
                asset_id: asset_id.clone(),
                amount: *amount,
            }));
            continue;
        }
        let Some(value_key) = parse_gem_link(description) else {
            continue;
        };
        let name = text(description, "name").to_string();
        items.push(GemItem {
            app_name: scraper::resolve_app_name(description, &name),
            name,
            image: format!(
                "https://steamcommunity-a.akamaihd.net/economy/image/{}",
                text(description, "icon_url")
            ),
            market_hash_name: market_hash_name.to_string(),
            item_type: scraper::resolve_item_type(description),
            is_marketable: description.get("marketable").and_then(Value::as_u64) == Some(1),
            value_key,
            asset_ids: copies
                .iter()
                .map(|(asset_id, _)| asset_id.clone())
                .collect(),
            id,
        });
    }
    (items, stacks)
}

async fn load(steam_id: &str, cookies: &SteamCookies) -> AppResult<(Vec<GemItem>, Stacks)> {
    let client = steam_client().map_err(|e| AppError::InventoryFetchFailed(e.to_string()))?;
    let (assets, descriptions) =
        scraper::fetch_inventory_pages(&client, steam_id, &cookie_header(steam_id, cookies))
            .await?;
    Ok(sort_inventory(&assets, &descriptions))
}

pub async fn fetch(steam_id: &str, cookies: &SteamCookies) -> AppResult<GemInventory> {
    let (items, stacks) = load(steam_id, cookies).await?;
    let sum = |stacks: &[Stack]| stacks.iter().map(|stack| stack.amount).sum();
    Ok(GemInventory {
        items,
        gems: sum(&stacks.gems),
        sacks: sum(&stacks.sacks),
        packable_sacks: stacks.gems.iter().map(|gems| gems.amount / SACK_SIZE).sum(),
    })
}

// Values

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
struct SavedValue {
    gems: u32,
    at: i64,
}

type SavedValues = BTreeMap<String, SavedValue>;

/// A value to look up.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ValueRequest {
    #[serde(flatten)]
    pub key: ValueKey,
    pub is_card: bool,
}

impl ValueRequest {
    /// The same for every card of a game.
    fn saved_as(&self) -> String {
        let ValueKey {
            app_id,
            item_type,
            foil,
        } = self.key;
        let border = if foil { "foil" } else { "normal" };
        if self.is_card {
            format!("{app_id}/card/{border}")
        } else {
            format!("{app_id}/{item_type}/{border}")
        }
    }
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ValueLookup {
    /// In the order they were asked for, `None` for one that couldn't be looked up.
    pub values: Vec<Option<u32>>,
    /// Steam wants us to stop asking for a while.
    pub is_rate_limited: bool,
}

fn values_path(app_handle: &AppHandle) -> AppResult<PathBuf> {
    Ok(platform::cache_dir(app_handle)?.join(VALUES_FILE))
}

/// Only a cache, so a missing or damaged file just means looking them up again.
fn read_values(path: &PathBuf) -> SavedValues {
    fs::read(path)
        .ok()
        .and_then(|json| serde_json::from_slice(&json).ok())
        .unwrap_or_default()
}

fn save_values(path: &PathBuf, found: SavedValues, now: i64) {
    let _lock = VALUES_FILE_LOCK
        .lock()
        .unwrap_or_else(PoisonError::into_inner);
    let mut saved = read_values(path);
    saved.extend(found);
    saved.retain(|_, value| now - value.at < VALUES_KEPT_SECS);
    if let Err(e) = atomic_write_json(path, &saved) {
        tracing::warn!(error = %e, "gems: couldn't save the values that were looked up");
    }
}

/// Steam writes these numbers as text in some replies.
fn number(value: &Value) -> Option<u64> {
    value
        .as_u64()
        .or_else(|| value.as_str()?.trim().parse().ok())
}

pub async fn values(app_handle: &AppHandle, requests: Vec<ValueRequest>) -> AppResult<ValueLookup> {
    let client = steam_client().map_err(|e| AppError::GemsFailed(e.to_string()))?;
    let path = values_path(app_handle)?;
    let now = chrono::Utc::now().timestamp();
    let mut known: HashMap<String, u32> = read_values(&path)
        .into_iter()
        .filter(|(_, value)| now - value.at < VALUES_KEPT_SECS)
        .map(|(key, value)| (key, value.gems))
        .collect();
    let mut found = SavedValues::new();
    let mut lookup = ValueLookup::default();
    for request in requests {
        let saved_as = request.saved_as();
        if !known.contains_key(&saved_as) && !lookup.is_rate_limited {
            let ValueKey {
                app_id,
                item_type,
                foil,
            } = request.key;
            let url = format!(
                "https://steamcommunity.com/auction/ajaxgetgoovalueforitemtype/?appid={app_id}&item_type={item_type}&border_color={}",
                u8::from(foil)
            );
            match client.get(&url).send().await {
                Ok(response) if response.status().as_u16() == 429 => {
                    tracing::warn!("gems: Steam is limiting value lookups");
                    lookup.is_rate_limited = true;
                }
                Ok(response) => {
                    let json: Value = response.json().await.unwrap_or_default();
                    if let Some(gems) = number(&json["goo_value"]).filter(|_| json["success"] == 1)
                    {
                        let gems = u32::try_from(gems).unwrap_or(u32::MAX);
                        known.insert(saved_as.clone(), gems);
                        found.insert(saved_as.clone(), SavedValue { gems, at: now });
                    }
                }
                Err(e) => tracing::warn!(app_id, error = %e, "gems: value lookup failed"),
            }
            tokio::time::sleep(LOOKUP_DELAY).await;
        }
        lookup.values.push(known.get(&saved_as).copied());
    }
    if !found.is_empty() {
        save_values(&path, found, now);
    }
    Ok(lookup)
}

// Turning in

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TurnInRequest {
    pub asset_id: String,
    pub app_id: u32,
    /// What the user was shown.
    pub gems: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    tag = "status"
)]
pub enum TurnInOutcome {
    Done { gems: u64 },
    Failed { message: String },
    RateLimited,
    Cancelled,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TurnInResult {
    pub asset_id: String,
    pub outcome: TurnInOutcome,
}

/// `expected` is only for the unlikely case that Steam confirms it without saying how many.
fn parse_turn_in(status: u16, body: &str, expected: u32) -> TurnInOutcome {
    let json: Value = serde_json::from_str(body).unwrap_or_default();
    if json["success"] == 1 {
        // One of the names in this reply has been seen with a space after it.
        let received = json.as_object().and_then(|reply| {
            reply
                .iter()
                .find(|(name, _)| name.trim() == "goo_value_received")
                .and_then(|(_, value)| number(value))
        });
        return TurnInOutcome::Done {
            gems: received.unwrap_or_else(|| expected.into()),
        };
    }
    let message = match (json["message"].as_str(), number(&json["success"])) {
        (Some(message), _) => message.to_string(),
        (None, Some(code)) => format!("Steam returned result {code}"),
        (None, None) => format!("unexpected response (HTTP {status})"),
    };
    TurnInOutcome::Failed { message }
}

/// Works through `requests` with `send`. After a rate limit or a stop, the rest is reported as such
/// without being sent.
async fn work_through<Sending>(
    requests: Vec<TurnInRequest>,
    run: &Run<'_>,
    delay: Duration,
    send: impl Fn(TurnInRequest) -> Sending,
    on_progress: impl Fn(usize),
) -> AppResult<Vec<TurnInResult>>
where
    Sending: Future<Output = AppResult<TurnInOutcome>>,
{
    let mut results: Vec<TurnInResult> = Vec::with_capacity(requests.len());
    let mut ended: Option<TurnInOutcome> = None;
    for (index, request) in requests.into_iter().enumerate() {
        if ended.is_none() && index > 0 {
            tokio::time::sleep(delay).await;
        }
        if ended.is_none() && run.is_stopped() {
            ended = Some(TurnInOutcome::Cancelled);
        }
        let outcome = match &ended {
            Some(outcome) => outcome.clone(),
            None => match send(request.clone()).await {
                Ok(outcome) => outcome,
                // What was already turned in is gone, so that has to be told rather than lost in an error.
                Err(e) if results.is_empty() => return Err(e),
                Err(e) => {
                    ended = Some(TurnInOutcome::Failed {
                        message: e.to_string(),
                    });
                    TurnInOutcome::Failed {
                        message: e.to_string(),
                    }
                }
            },
        };
        if outcome == TurnInOutcome::RateLimited {
            ended = Some(TurnInOutcome::RateLimited);
        }
        results.push(TurnInResult {
            asset_id: request.asset_id,
            outcome,
        });
        on_progress(index + 1);
    }
    Ok(results)
}

pub async fn turn_in(
    app_handle: &AppHandle,
    steam_id: &str,
    cookies: &SteamCookies,
    requests: Vec<TurnInRequest>,
) -> AppResult<Vec<TurnInResult>> {
    let run = RUNS.start(steam_id).ok_or(AppError::GemsRunning)?;
    let client = steam_client().map_err(|e| AppError::GemsFailed(e.to_string()))?;
    let cookie_value = cookie_header(steam_id, cookies);
    let url = format!("https://steamcommunity.com/profiles/{steam_id}/ajaxgrindintogoo/");
    let total = requests.len();
    tracing::info!(steam_id, total, "gems: turning items in");
    emit_progress(app_handle, GEM_RUN_PROGRESS_EVENT, steam_id, 0, total);

    let (client, url, cookie_value) = (&client, &url, &cookie_value);
    let send = |request: TurnInRequest| async move {
        let form = [
            ("sessionid", cookies.sid.clone()),
            ("appid", request.app_id.to_string()),
            ("assetid", request.asset_id.clone()),
            ("contextid", "6".to_string()),
            ("goo_value_expected", request.gems.to_string()),
        ];
        // Without an answer it may have worked, and trying again would then report it as failed.
        let sent = send_with_retry("gems", NoAnswer::GiveUp, || {
            post(client, url, steam_id, cookie_value).form(&form)
        })
        .await;
        let outcome = match sent {
            Sent::Response(response) if is_session_revoked(&response) => {
                return Err(AppError::SteamCommunitySessionExpired(steam_id.to_string()))
            }
            Sent::Response(response) => {
                let status = response.status().as_u16();
                let body = response.text().await.unwrap_or_default();
                parse_turn_in(status, &body, request.gems)
            }
            Sent::RateLimited => TurnInOutcome::RateLimited,
            Sent::Failed(message) => TurnInOutcome::Failed { message },
        };
        let (app_id, asset_id) = (request.app_id, &request.asset_id);
        match &outcome {
            TurnInOutcome::Done { gems } => {
                tracing::info!(steam_id, app_id, asset_id, gems, "gems: item turned in");
                let counts = Counts {
                    gems: *gems,
                    ..Default::default()
                };
                history::record(app_handle, steam_id, Some(app_id), counts);
            }
            other => {
                tracing::warn!(steam_id, app_id, asset_id, outcome = ?other, "gems: item not turned in")
            }
        }
        Ok(outcome)
    };
    let results = work_through(requests, &run, TURN_IN_DELAY, send, |done| {
        emit_progress(app_handle, GEM_RUN_PROGRESS_EVENT, steam_id, done, total)
    })
    .await?;
    let turned_in = results
        .iter()
        .filter(|result| matches!(result.outcome, TurnInOutcome::Done { .. }))
        .count();
    tracing::info!(
        steam_id,
        total,
        turned_in,
        "gems: finished turning items in"
    );
    Ok(results)
}

/// Stops the account's run after the item it's on.
pub fn cancel(steam_id: &str) {
    if RUNS.stop(steam_id) {
        tracing::info!(steam_id, "gems: stop requested");
    }
}

fn post(
    client: &reqwest::Client,
    url: &str,
    steam_id: &str,
    cookie_value: &str,
) -> reqwest::RequestBuilder {
    client
        .post(url)
        .header("Cookie", cookie_value)
        .header("Origin", "https://steamcommunity.com")
        .header(
            "Referer",
            format!("https://steamcommunity.com/profiles/{steam_id}/inventory/"),
        )
}

// Sacks

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Exchange {
    Pack,
    Unpack,
}

/// How many sacks to make from, or open in, each stack. `None` if there aren't enough.
fn split(exchange: Exchange, stacks: &[Stack], sacks: u64) -> Option<Vec<(String, u64)>> {
    let mut left = sacks;
    let mut parts = Vec::new();
    for stack in stacks {
        let available = match exchange {
            Exchange::Pack => stack.amount / SACK_SIZE,
            Exchange::Unpack => stack.amount,
        };
        let taken = available.min(left);
        if taken > 0 {
            parts.push((stack.asset_id.clone(), taken));
            left -= taken;
        }
    }
    (left == 0 && sacks > 0).then_some(parts)
}

pub async fn exchange(
    steam_id: &str,
    cookies: &SteamCookies,
    exchange: Exchange,
    sacks: u64,
) -> AppResult<()> {
    let _run = RUNS.start(steam_id).ok_or(AppError::GemsRunning)?;
    let (_, stacks) = load(steam_id, cookies).await?;
    let from = match exchange {
        Exchange::Pack => &stacks.gems,
        Exchange::Unpack => &stacks.sacks,
    };
    let parts = split(exchange, from, sacks)
        .ok_or_else(|| AppError::GemsFailed("not enough left".to_string()))?;

    let client = steam_client().map_err(|e| AppError::GemsFailed(e.to_string()))?;
    let cookie_value = cookie_header(steam_id, cookies);
    let url = format!("https://steamcommunity.com/profiles/{steam_id}/ajaxexchangegoo/");
    for (asset_id, sacks) in parts {
        // In units of 1 gem or 1 sack, the way Steam's own window counts them.
        let (size_in, amount_in, size_out, amount_out) = match exchange {
            Exchange::Pack => (1, sacks * SACK_SIZE, SACK_SIZE, sacks),
            Exchange::Unpack => (SACK_SIZE, sacks, 1, sacks * SACK_SIZE),
        };
        let form = [
            ("sessionid", cookies.sid.clone()),
            ("appid", "753".to_string()),
            ("assetid", asset_id),
            ("goo_denomination_in", size_in.to_string()),
            ("goo_amount_in", amount_in.to_string()),
            ("goo_denomination_out", size_out.to_string()),
            ("goo_amount_out_expected", amount_out.to_string()),
        ];
        let sent = send_with_retry("gems", NoAnswer::GiveUp, || {
            post(&client, &url, steam_id, &cookie_value).form(&form)
        })
        .await;
        let error = match sent {
            Sent::Response(response) if is_session_revoked(&response) => {
                return Err(AppError::SteamCommunitySessionExpired(steam_id.to_string()))
            }
            Sent::Response(response) => {
                let status = response.status();
                let json: Value = response.json().await.unwrap_or_default();
                match number(&json["success"]) {
                    Some(1) => None,
                    Some(code) => Some(format!("Steam returned result {code}")),
                    None => Some(format!("unexpected response (HTTP {status})")),
                }
            }
            Sent::RateLimited => Some("rate limited".to_string()),
            Sent::Failed(message) => Some(message),
        };
        if let Some(error) = error {
            tracing::warn!(steam_id, ?exchange, sacks, %error, "gems: sacks not exchanged");
            return Err(AppError::GemsFailed(error));
        }
        tracing::info!(steam_id, ?exchange, sacks, "gems: sacks exchanged");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::cell::RefCell;
    use std::future::ready;

    use serde_json::json;

    use super::*;

    fn description(class: &str, name: &str, hash: &str, marketable: u8, link: &str) -> Value {
        json!({
            "classid": class, "instanceid": "0", "name": name, "market_hash_name": hash,
            "marketable": marketable, "icon_url": "icon", "type": "Portal Trading Card",
            "tags": [{ "category": "item_class", "internal_name": "item_class_2" }],
            "owner_actions": [
                { "link": "https://steamcommunity.com/my/gamecards/400/" },
                { "link": link },
            ],
        })
    }

    fn asset(class: &str, id: &str, amount: &str) -> Value {
        json!({ "classid": class, "instanceid": "0", "assetid": id, "amount": amount })
    }

    #[test]
    fn sorts_items_gems_and_sacks() {
        let link = "javascript:GetGooValue( '%contextid%', '%assetid%', 385200, 3, 1 )";
        let descriptions = [
            description("1", "Laser", "385200-Laser", 0, link),
            description("2", "Gems", GEMS_HASH_NAME, 0, ""),
            description("3", "Sack of Gems", SACK_HASH_NAME, 1, ""),
            description("4", "Something else", "753-Other", 1, "https://example.com"),
        ];
        let assets = [
            asset("1", "10", "1"),
            asset("1", "11", "1"),
            asset("2", "20", "1500"),
            asset("2", "21", "700"),
            asset("3", "30", "2"),
            asset("4", "40", "1"),
        ];
        let (items, stacks) = sort_inventory(&assets, &descriptions);
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].asset_ids, ["10", "11"]);
        assert!(!items[0].is_marketable);
        let key = ValueKey {
            app_id: 385200,
            item_type: 3,
            foil: true,
        };
        assert_eq!(items[0].value_key, key);
        assert_eq!(stacks.gems.len(), 2);
        assert_eq!(stacks.sacks[0].amount, 2);
    }

    #[test]
    fn cards_of_a_game_share_a_value() {
        let request = |item_type, foil, is_card| ValueRequest {
            key: ValueKey {
                app_id: 440,
                item_type,
                foil,
            },
            is_card,
        };
        let name = |item_type, foil, is_card| request(item_type, foil, is_card).saved_as();
        assert_eq!(name(2, false, true), name(9, false, true));
        assert_ne!(name(2, false, true), name(2, true, true));
        assert_ne!(name(11, false, false), name(12, false, false));
    }

    #[test]
    fn only_steams_yes_counts() {
        let done = |gems| TurnInOutcome::Done { gems };
        for (body, expected) in [
            (r#"{"success":1,"goo_value_received":"17"}"#, done(17)),
            (r#"{"success":1,"goo_value_received ":" 17"}"#, done(17)),
            (r#"{"success":1}"#, done(3)),
        ] {
            assert_eq!(parse_turn_in(200, body, 3), expected, "{body}");
        }
        for body in [
            r#"{"success":42}"#,
            r#"{"success":false,"message":"No"}"#,
            "null",
            "<html>",
            "",
        ] {
            let outcome = parse_turn_in(200, body, 3);
            assert!(matches!(outcome, TurnInOutcome::Failed { .. }), "{body}");
        }
    }

    fn requests(count: usize) -> Vec<TurnInRequest> {
        (0..count)
            .map(|index| TurnInRequest {
                asset_id: index.to_string(),
                app_id: 440,
                gems: 1,
            })
            .collect()
    }

    /// Runs three items with these replies, and returns the outcomes with how many were really sent.
    async fn run_with(replies: Vec<AppResult<TurnInOutcome>>) -> (Vec<TurnInOutcome>, usize) {
        let runs = Runs::default();
        let run = runs.start("1").unwrap();
        let sent = RefCell::new(0);
        let replies = RefCell::new(replies.into_iter());
        let send = |_| {
            *sent.borrow_mut() += 1;
            ready(replies.borrow_mut().next().expect("no more requests"))
        };
        let results = work_through(requests(3), &run, Duration::ZERO, send, |_| {})
            .await
            .unwrap();
        let sent = *sent.borrow();
        (results.into_iter().map(|r| r.outcome).collect(), sent)
    }

    fn failed() -> TurnInOutcome {
        TurnInOutcome::Failed {
            message: "No".to_string(),
        }
    }

    #[tokio::test]
    async fn one_refused_item_doesnt_end_the_run() {
        let done = TurnInOutcome::Done { gems: 1 };
        let (outcomes, sent) =
            run_with(vec![Ok(done.clone()), Ok(failed()), Ok(done.clone())]).await;
        assert_eq!(outcomes, [done.clone(), failed(), done]);
        assert_eq!(sent, 3);
    }

    #[tokio::test]
    async fn a_rate_limit_ends_the_run() {
        let done = TurnInOutcome::Done { gems: 1 };
        let (outcomes, sent) =
            run_with(vec![Ok(done.clone()), Ok(TurnInOutcome::RateLimited)]).await;
        let limited = TurnInOutcome::RateLimited;
        assert_eq!(outcomes, [done, limited.clone(), limited]);
        assert_eq!(sent, 2);
    }

    #[tokio::test]
    async fn signing_out_halfway_keeps_what_was_done() {
        let done = TurnInOutcome::Done { gems: 1 };
        let error = AppError::SteamCommunitySessionExpired("1".to_string());
        let (outcomes, sent) = run_with(vec![Ok(done.clone()), Err(error)]).await;
        assert_eq!(outcomes[0], done);
        assert!(matches!(outcomes[2], TurnInOutcome::Failed { .. }));
        assert_eq!(sent, 2);
    }

    #[tokio::test]
    async fn stopping_leaves_the_rest_alone() {
        let runs = Runs::default();
        let run = runs.start("1").unwrap();
        let send = |_| {
            runs.stop("1");
            ready(Ok(TurnInOutcome::Done { gems: 1 }))
        };
        let results = work_through(requests(3), &run, Duration::ZERO, send, |_| {})
            .await
            .unwrap();
        let cancelled = |r: &&TurnInResult| r.outcome == TurnInOutcome::Cancelled;
        assert_eq!(results.iter().filter(cancelled).count(), 2);
    }

    #[test]
    fn sacks_come_from_as_many_stacks_as_needed() {
        let stack = |id: &str, amount| Stack {
            asset_id: id.to_string(),
            amount,
        };
        let gems = [stack("a", 1500), stack("b", 700), stack("c", 2100)];
        let part = |id: &str, sacks| (id.to_string(), sacks);
        assert_eq!(
            split(Exchange::Pack, &gems, 3),
            Some(vec![part("a", 1), part("c", 2)])
        );
        // 4,300 gems, but never 1,000 left over in one stack.
        assert_eq!(split(Exchange::Pack, &gems, 4), None);
        assert_eq!(split(Exchange::Pack, &gems, 0), None);
        let sacks = [stack("d", 2), stack("e", 1)];
        assert_eq!(
            split(Exchange::Unpack, &sacks, 3),
            Some(vec![part("d", 2), part("e", 1)])
        );
    }
}
