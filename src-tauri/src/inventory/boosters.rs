//! Booster packs: which ones the account can make from gems, making them, and opening the ones it owns.
//!
//! The requests are the ones Steam's own Booster Creator and inventory pages send (its `badges.js`).
//!
//! - **What can be made** ([`fetch_games`]): one page has every game with its price, and the gems the
//!   account has.
//! - **Making** ([`make`]): Steam allows one pack per game per day and charges its own price, so a run
//!   reads the page again first and doesn't send anything it knows will be refused, or costs more than the
//!   user saw. An unclear answer is checked against the page too.
//! - **Opening** ([`open`]): only ever what the user asked for, never by itself.
//!
//! The daily list ([`super::booster_list`]) makes packs through [`make`] as well. Making or opening several
//! at once, and the daily list, are Gamer, gated in the frontend like "Craft all".

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{LazyLock, Mutex, PoisonError};
use std::time::Duration;

use crate::host::AppHandle;
use chrono::{DateTime, Datelike, NaiveDateTime, Utc};
use scraper::Html;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::error::{AppError, AppResult};
use crate::history::{self, Counts};
use crate::steam_community::session::is_session_revoked;
use crate::steam_community::{cookie_header, steam_client, SteamCookies};

use super::gems::{number, text};
use super::runs::{
    emit_progress, send_with_retry, work_through, NoAnswer, Outcome, Run, Runs, Sent,
};
use super::scraper as inventory;

pub const BOOSTER_RUN_PROGRESS_EVENT: &str = "booster-run-progress";

/// Pause between two packs. Steam publishes no limit for this.
const DELAY: Duration = Duration::from_secs(2);
const CREATOR_URL: &str = "https://steamcommunity.com/tradingcards/boostercreator/";
const PACK_ITEM_TYPE: &str = "item_class_5";

/// Why a pack wasn't made, known without asking Steam. The frontend has a text for each.
const ALREADY_MADE: &str = "already_made";
const NOT_ENOUGH_GEMS: &str = "not_enough_gems";
const PRICE_CHANGED: &str = "price_changed";
const NOT_AVAILABLE: &str = "not_available";

static RUNS: LazyLock<Runs> = LazyLock::new(Runs::default);

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BoosterGame {
    pub app_id: u32,
    pub name: String,
    #[serde(skip)]
    series: u64,
    /// In gems.
    pub price: u64,
    /// `false` once today's pack is made.
    pub is_available: bool,
    /// When the next one can be made, if Steam's text for it could be read.
    pub available_at_ms: Option<i64>,
}

/// Gems that can be traded make a pack that can be traded, so Steam counts them apart.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
struct Balance {
    tradable: u64,
    untradable: u64,
}

impl Balance {
    fn total(self) -> u64 {
        self.tradable + self.untradable
    }

    /// Steam's `tradability_preference`. A pack that can be traded is worth more, so that comes first, as
    /// long as there are enough gems for it.
    fn preference(self, price: u64) -> u8 {
        match self {
            Self { untradable: 0, .. } => 2,
            Self { tradable, .. } if tradable >= price => 1,
            _ => 3,
        }
    }
}

#[derive(Debug, Default)]
struct Creator {
    games: Vec<BoosterGame>,
    balance: Balance,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BoosterGames {
    pub games: Vec<BoosterGame>,
    pub gems: u64,
}

/// Steam's "3 Sep @ 5:12pm" as a time. It leaves out the year, and is in UTC because of the cookie sent by
/// [`load`].
fn parse_available_at(text: &str, now: DateTime<Utc>) -> Option<i64> {
    // The next pack is at most a day away, so anything else was misread.
    let is_soon = |time: &DateTime<Utc>| (-1..=25).contains(&(*time - now).num_hours());
    [now.year(), now.year() + 1]
        .into_iter()
        .flat_map(|year| {
            ["%d %b @ %I:%M%P %Y", "%b %d @ %I:%M%P %Y"].map(|format| {
                NaiveDateTime::parse_from_str(&format!("{} {year}", text.trim()), format)
            })
        })
        .filter_map(|time| time.ok().map(|time| time.and_utc()))
        .find(is_soon)
        .map(|time| time.timestamp_millis())
}

/// The names in the page's data are already escaped for HTML.
fn unescape(name: &str) -> String {
    Html::parse_fragment(name).root_element().text().collect()
}

/// The arguments of the page's `CBoosterCreatorPage.Init( [games], parseFloat( "gems" ), parseFloat(
/// "tradable" ), parseFloat( "untradable" ), ... )`.
fn parse_creator(html: &str, now: DateTime<Utc>) -> Option<Creator> {
    let arguments = html.split_once("CBoosterCreatorPage.Init(")?.1.trim_start();
    let mut json = serde_json::Deserializer::from_str(arguments).into_iter::<Vec<Value>>();
    let catalog = json.next()?.ok()?;
    let mut amounts = arguments[json.byte_offset()..]
        .split("parseFloat(")
        .skip(1)
        .map(|part| {
            let amount = part.split(')').next().unwrap_or("");
            amount
                .trim_matches(|c: char| c.is_whitespace() || c == '"')
                .parse::<f64>()
                .unwrap_or(0.0) as u64
        });
    let _total = amounts.next()?;
    let balance = Balance {
        tradable: amounts.next()?,
        untradable: amounts.next()?,
    };
    let games = catalog
        .iter()
        .filter_map(|game| {
            Some(BoosterGame {
                app_id: number(&game["appid"])?.try_into().ok()?,
                name: unescape(text(game, "name")),
                series: number(&game["series"])?,
                price: number(&game["price"])?,
                is_available: !game["unavailable"].as_bool().unwrap_or(false),
                available_at_ms: parse_available_at(text(game, "available_at_time"), now),
            })
        })
        .collect();
    Some(Creator { games, balance })
}

async fn load(steam_id: &str, cookies: &SteamCookies) -> AppResult<Creator> {
    let client = steam_client().map_err(|e| AppError::BoostersFailed(e.to_string()))?;
    let cookie = format!("{}; timezoneOffset=0,0", cookie_header(steam_id, cookies));
    let sent = send_with_retry("boosters", NoAnswer::Retry, || {
        client
            .get(CREATOR_URL)
            .query(&[("l", "english")])
            .header("Cookie", &cookie)
    })
    .await;
    let response = match sent {
        Sent::Response(response) if is_session_revoked(&response) => {
            return Err(AppError::SteamCommunitySessionExpired(steam_id.to_string()))
        }
        Sent::Response(response) => response,
        Sent::RateLimited => return Err(AppError::BoostersFailed("rate limited".to_string())),
        Sent::Failed(message) => return Err(AppError::BoostersFailed(message)),
    };
    let status = response.status();
    let html = response
        .text()
        .await
        .map_err(|e| AppError::BoostersFailed(e.to_string()))?;
    parse_creator(&html, Utc::now()).ok_or_else(|| {
        AppError::BoostersFailed(format!("not the Booster Creator page (HTTP {status})"))
    })
}

pub async fn fetch_games(steam_id: &str, cookies: &SteamCookies) -> AppResult<BoosterGames> {
    let Creator { games, balance } = load(steam_id, cookies).await?;
    Ok(BoosterGames {
        games,
        gems: balance.total(),
    })
}

// Making

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MakeRequest {
    pub app_id: u32,
    /// What the user was shown.
    pub price: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Made {
    pub gems: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MakeResult {
    pub app_id: u32,
    pub outcome: Outcome<Made>,
}

/// Why Steam would refuse to make this pack, or why the user wouldn't want it. `spendable` leaves out the
/// gems to keep.
fn refusal(game: Option<&BoosterGame>, shown_price: u64, spendable: u64) -> Option<&'static str> {
    match game {
        None => Some(NOT_AVAILABLE),
        Some(game) if !game.is_available => Some(ALREADY_MADE),
        Some(game) if game.price > shown_price => Some(PRICE_CHANGED),
        Some(game) if game.price > spendable => Some(NOT_ENOUGH_GEMS),
        Some(_) => None,
    }
}

/// The gems left after making a pack, or `None` if Steam didn't say it made one.
fn parse_made(body: &str) -> Option<Balance> {
    let json: Value = serde_json::from_str(body).ok()?;
    let id = &json["purchase_result"]["communityitemid"];
    number(id).filter(|id| *id > 0)?;
    // Also seen as "123.00".
    let amount = |key: &str| {
        let value = &json[key];
        let amount = value.as_f64().or_else(|| value.as_str()?.parse().ok());
        amount.map(|amount| amount as u64)
    };
    Some(Balance {
        tradable: amount("tradable_goo_amount")?,
        untradable: amount("untradable_goo_amount")?,
    })
}

/// Makes a pack for each of `requests`, in order, without going below `keep` gems.
pub async fn make(
    app_handle: &AppHandle,
    steam_id: &str,
    cookies: &SteamCookies,
    requests: Vec<MakeRequest>,
    keep: u64,
) -> AppResult<Vec<MakeResult>> {
    let run = RUNS.start(steam_id).ok_or(AppError::BoostersRunning)?;
    let creator = load(steam_id, cookies).await?;
    let results = make_from(app_handle, steam_id, cookies, &run, creator, requests, keep).await?;
    Ok(results)
}

/// [`make`] for the daily list, which only has names, so whatever each costs today is what was "shown".
/// `None` if the account's packs are being worked on already.
pub(super) async fn make_daily(
    app_handle: &AppHandle,
    steam_id: &str,
    cookies: &SteamCookies,
    app_ids: Vec<u32>,
    keep: u64,
) -> AppResult<Option<(Vec<MakeResult>, Vec<BoosterGame>)>> {
    let Some(run) = RUNS.start(steam_id) else {
        return Ok(None);
    };
    let creator = load(steam_id, cookies).await?;
    let games = creator.games.clone();
    let requests = app_ids
        .into_iter()
        .map(|app_id| MakeRequest {
            app_id,
            price: u64::MAX,
        })
        .collect();
    let results = make_from(app_handle, steam_id, cookies, &run, creator, requests, keep).await?;
    let auto_boosters = made_count(&results);
    let counts = Counts {
        auto_boosters,
        ..Default::default()
    };
    if auto_boosters > 0 {
        history::record(app_handle, steam_id, None, counts);
    }
    Ok(Some((results, games)))
}

fn made_count(results: &[MakeResult]) -> u64 {
    results
        .iter()
        .filter(|result| matches!(result.outcome, Outcome::Done(_)))
        .count() as u64
}

async fn make_from(
    app_handle: &AppHandle,
    steam_id: &str,
    cookies: &SteamCookies,
    run: &Run<'_>,
    creator: Creator,
    requests: Vec<MakeRequest>,
    keep: u64,
) -> AppResult<Vec<MakeResult>> {
    let client = steam_client().map_err(|e| AppError::BoostersFailed(e.to_string()))?;
    let cookie_value = cookie_header(steam_id, cookies);
    let total = requests.len();
    tracing::info!(steam_id, total, keep, "boosters: making packs");
    emit_progress(app_handle, BOOSTER_RUN_PROGRESS_EVENT, steam_id, 0, total);

    let balance = Mutex::new(creator.balance);
    // Skipped ones don't bother Steam, so there's only a pause between ones that were really sent.
    let has_sent = AtomicBool::new(false);
    let (client, cookie_value, games) = (&client, &cookie_value, &creator.games);
    let (balance, has_sent) = (&balance, &has_sent);
    let send = |request: MakeRequest| async move {
        let app_id = request.app_id;
        let left = *balance.lock().unwrap_or_else(PoisonError::into_inner);
        let game = games.iter().find(|game| game.app_id == app_id);
        let spendable = left.total().saturating_sub(keep);
        let game = match (game, refusal(game, request.price, spendable)) {
            (Some(game), None) => game,
            (_, reason) => {
                let reason = reason.unwrap_or(NOT_AVAILABLE);
                tracing::debug!(steam_id, app_id, reason, "boosters: pack skipped");
                return Ok(Outcome::failed(reason));
            }
        };
        if has_sent.swap(true, Ordering::Relaxed) {
            tokio::time::sleep(DELAY).await;
        }
        let form = [
            ("sessionid", cookies.sid.clone()),
            ("appid", app_id.to_string()),
            ("series", game.series.to_string()),
            (
                "tradability_preference",
                left.preference(game.price).to_string(),
            ),
        ];
        let sent = send_with_retry("boosters", NoAnswer::GiveUp, || {
            client
                .post("https://steamcommunity.com/tradingcards/ajaxcreatebooster/")
                .header("Cookie", cookie_value)
                .header("Origin", "https://steamcommunity.com")
                .header("Referer", CREATOR_URL)
                .form(&form)
        })
        .await;
        let (made, problem) = match sent {
            Sent::Response(response) if is_session_revoked(&response) => {
                return Err(AppError::SteamCommunitySessionExpired(steam_id.to_string()))
            }
            Sent::Response(response) => {
                let status = response.status();
                let body = response.text().await.unwrap_or_default();
                (parse_made(&body), format!("HTTP {status}"))
            }
            Sent::RateLimited => return Ok(Outcome::RateLimited),
            Sent::Failed(message) => (None, message),
        };
        // Without a clear yes it may still have worked. Then today's pack for this game is gone.
        let made = match made {
            Some(left) => Some(left),
            None => load(steam_id, cookies).await.ok().and_then(|now| {
                let game = now.games.iter().find(|game| game.app_id == app_id)?;
                (!game.is_available).then_some(now.balance)
            }),
        };
        let Some(left) = made else {
            tracing::warn!(steam_id, app_id, %problem, "boosters: pack not made");
            return Ok(Outcome::failed(problem));
        };
        *balance.lock().unwrap_or_else(PoisonError::into_inner) = left;
        let gems = game.price;
        tracing::info!(steam_id, app_id, name = %game.name, gems, "boosters: pack made");
        let counts = Counts {
            boosters: 1,
            ..Default::default()
        };
        history::record(app_handle, steam_id, Some(app_id), counts);
        Ok(Outcome::Done(Made { gems }))
    };
    let results: Vec<_> = work_through(requests, run, Duration::ZERO, send, |done| {
        emit_progress(
            app_handle,
            BOOSTER_RUN_PROGRESS_EVENT,
            steam_id,
            done,
            total,
        )
    })
    .await?
    .into_iter()
    .map(|(request, outcome)| MakeResult {
        app_id: request.app_id,
        outcome,
    })
    .collect();
    let made = made_count(&results);
    tracing::info!(steam_id, total, made, "boosters: finished making packs");
    Ok(results)
}

/// Stops the account's run after the pack it's on.
pub fn cancel(steam_id: &str) {
    if RUNS.stop(steam_id) {
        tracing::info!(steam_id, "boosters: stop requested");
    }
}

// Opening

/// Packs of one game. The ones that can and can't be sold are listed apart.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BoosterPacks {
    pub id: String,
    pub app_id: u32,
    pub name: String,
    pub is_marketable: bool,
    pub asset_ids: Vec<String>,
}

fn sort_packs(assets: &[Value], descriptions: &[Value]) -> Vec<BoosterPacks> {
    let copies = inventory::asset_quantities(assets);
    let mut packs: Vec<_> = descriptions
        .iter()
        .filter(|description| inventory::resolve_item_type(description) == PACK_ITEM_TYPE)
        .filter_map(|description| {
            let (class, instance) = (
                text(description, "classid"),
                text(description, "instanceid"),
            );
            let id = format!("{class}_{instance}");
            // "440-Team Fortress 2 Booster Pack"
            let (app_id, name) = text(description, "market_hash_name").split_once('-')?;
            Some(BoosterPacks {
                app_id: app_id.parse().ok()?,
                name: name.trim_end_matches(" Booster Pack").to_string(),
                is_marketable: number(&description["marketable"]) == Some(1),
                asset_ids: copies
                    .get(&id)?
                    .iter()
                    .map(|(asset_id, _)| asset_id.clone())
                    .collect(),
                id,
            })
        })
        .collect();
    packs.sort_by_key(|pack| pack.name.to_lowercase());
    packs
}

/// The packs the account owns.
pub async fn fetch_packs(steam_id: &str, cookies: &SteamCookies) -> AppResult<Vec<BoosterPacks>> {
    let client = steam_client().map_err(|e| AppError::InventoryFetchFailed(e.to_string()))?;
    let cookie_value = cookie_header(steam_id, cookies);
    let (assets, descriptions) =
        inventory::fetch_inventory_pages(&client, steam_id, &cookie_value).await?;
    Ok(sort_packs(&assets, &descriptions))
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenRequest {
    pub asset_id: String,
    pub app_id: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenedCard {
    pub name: String,
    pub image: String,
    pub foil: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Opened {
    pub cards: Vec<OpenedCard>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenResult {
    pub asset_id: String,
    pub outcome: Outcome<Opened>,
}

fn parse_opened(status: u16, body: &str) -> Outcome<Opened> {
    let json: Value = serde_json::from_str(body).unwrap_or_default();
    let is_foil = |card: &Value| {
        card["foil"]
            .as_bool()
            .unwrap_or(number(&card["foil"]) == Some(1))
    };
    match json["rgItems"].as_array() {
        Some(cards) if !cards.is_empty() => Outcome::Done(Opened {
            cards: cards
                .iter()
                .map(|card| OpenedCard {
                    name: unescape(text(card, "name")),
                    image: text(card, "image").to_string(),
                    foil: is_foil(card),
                })
                .collect(),
        }),
        _ => match number(&json["success"]) {
            Some(code) => Outcome::failed(format!("Steam returned result {code}")),
            None => Outcome::failed(format!("unexpected response (HTTP {status})")),
        },
    }
}

/// Opens each of `requests`, in order, which can't be undone.
pub async fn open(
    app_handle: &AppHandle,
    steam_id: &str,
    cookies: &SteamCookies,
    requests: Vec<OpenRequest>,
) -> AppResult<Vec<OpenResult>> {
    let run = RUNS.start(steam_id).ok_or(AppError::BoostersRunning)?;
    let client = steam_client().map_err(|e| AppError::BoostersFailed(e.to_string()))?;
    let cookie_value = cookie_header(steam_id, cookies);
    let profile = format!("https://steamcommunity.com/profiles/{steam_id}");
    let total = requests.len();
    tracing::info!(steam_id, total, "boosters: opening packs");
    emit_progress(app_handle, BOOSTER_RUN_PROGRESS_EVENT, steam_id, 0, total);

    let (client, cookie_value, profile) = (&client, &cookie_value, &profile);
    let send = |request: OpenRequest| async move {
        let form = [
            ("sessionid", cookies.sid.clone()),
            ("appid", request.app_id.to_string()),
            ("communityitemid", request.asset_id.clone()),
        ];
        let sent = send_with_retry("boosters", NoAnswer::GiveUp, || {
            client
                .post(format!("{profile}/ajaxunpackbooster/"))
                .header("Cookie", cookie_value)
                .header("Origin", "https://steamcommunity.com")
                .header("Referer", format!("{profile}/inventory/"))
                .form(&form)
        })
        .await;
        let outcome = match sent {
            Sent::Response(response) if is_session_revoked(&response) => {
                return Err(AppError::SteamCommunitySessionExpired(steam_id.to_string()))
            }
            Sent::Response(response) => {
                let status = response.status().as_u16();
                parse_opened(status, &response.text().await.unwrap_or_default())
            }
            Sent::RateLimited => Outcome::RateLimited,
            Sent::Failed(message) => Outcome::failed(message),
        };
        let (app_id, asset_id) = (request.app_id, &request.asset_id);
        match &outcome {
            Outcome::Done(Opened { cards }) => {
                let cards: Vec<_> = cards.iter().map(|card| card.name.as_str()).collect();
                tracing::info!(steam_id, app_id, asset_id, ?cards, "boosters: pack opened");
            }
            other => {
                tracing::warn!(steam_id, app_id, asset_id, outcome = ?other, "boosters: pack not opened")
            }
        }
        Ok(outcome)
    };
    let results = work_through(requests, &run, DELAY, send, |done| {
        emit_progress(
            app_handle,
            BOOSTER_RUN_PROGRESS_EVENT,
            steam_id,
            done,
            total,
        )
    })
    .await?;
    Ok(results
        .into_iter()
        .map(|(request, outcome)| OpenResult {
            asset_id: request.asset_id,
            outcome,
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use chrono::TimeZone;
    use serde_json::json;

    use super::*;

    fn now() -> DateTime<Utc> {
        Utc.with_ymd_and_hms(2026, 12, 31, 20, 0, 0).unwrap()
    }

    #[test]
    fn reads_the_creator_page() {
        let html = r#"<script>CBoosterCreatorPage.Init(
			[{"appid":730,"name":"Counter-Strike 2","series":1,"price":"1200"},{"appid":359550,"name":"Tom Clancy&#039;s &amp; Co","series":2,"price":"600","unavailable":true,"available_at_time":"1 Jan @ 5:12pm"}],
			parseFloat( "1503" ),
			parseFloat( "1500" ),
			parseFloat( "3" ),
			"\t<div class=\"booster_option\">" );</script>"#;
        let creator = parse_creator(html, now()).unwrap();
        assert_eq!(
            creator.balance,
            Balance {
                tradable: 1500,
                untradable: 3
            }
        );
        let [first, second] = &creator.games[..] else {
            panic!("{:?}", creator.games)
        };
        assert!(first.is_available);
        assert_eq!((first.price, first.available_at_ms), (1200, None));
        assert!(!second.is_available);
        assert_eq!(
            (second.name.as_str(), second.series),
            ("Tom Clancy's & Co", 2)
        );
        let next = Utc.with_ymd_and_hms(2027, 1, 1, 17, 12, 0).unwrap();
        assert_eq!(second.available_at_ms, Some(next.timestamp_millis()));
        assert!(parse_creator("<html>Sign in</html>", now()).is_none());
    }

    #[test]
    fn only_believes_a_time_within_the_next_day() {
        for text in ["", "tomorrow", "5 Jan @ 5:12pm", "30 Dec @ 5:12pm"] {
            assert_eq!(parse_available_at(text, now()), None, "{text}");
        }
        assert!(parse_available_at("Jan 1 @ 5:12am", now()).is_some());
    }

    #[test]
    fn tradable_gems_go_first() {
        let preference = |tradable, untradable| {
            Balance {
                tradable,
                untradable,
            }
            .preference(1000)
        };
        assert_eq!(preference(1000, 0), 2);
        assert_eq!(preference(1000, 5), 1);
        assert_eq!(preference(999, 5), 3);
    }

    #[test]
    fn skips_what_steam_would_refuse() {
        let game = |price, is_available| BoosterGame {
            app_id: 440,
            name: String::new(),
            series: 1,
            price,
            is_available,
            available_at_ms: None,
        };
        assert_eq!(refusal(Some(&game(500, true)), 500, 500), None);
        assert_eq!(refusal(None, 500, 500), Some(NOT_AVAILABLE));
        assert_eq!(
            refusal(Some(&game(500, false)), 500, 500),
            Some(ALREADY_MADE)
        );
        assert_eq!(
            refusal(Some(&game(501, true)), 500, 999),
            Some(PRICE_CHANGED)
        );
        assert_eq!(
            refusal(Some(&game(500, true)), 500, 499),
            Some(NOT_ENOUGH_GEMS)
        );
    }

    #[test]
    fn only_counts_a_pack_steam_named() {
        let body = r#"{"purchase_result":{"appid":440,"communityitemid":"123"},"goo_amount":"5","tradable_goo_amount":"3.00","untradable_goo_amount":2}"#;
        let left = Balance {
            tradable: 3,
            untradable: 2,
        };
        assert_eq!(parse_made(body), Some(left));
        for body in [
            r#"{"purchase_eresult":2,"goo_amount":"5"}"#,
            r#"{"purchase_result":{"communityitemid":0}}"#,
            "null",
            "",
        ] {
            assert_eq!(parse_made(body), None, "{body}");
        }
    }

    #[test]
    fn finds_the_packs_in_an_inventory() {
        let description = |class: &str, item_class: &str, hash: &str| {
            json!({
                "classid": class, "instanceid": "0", "market_hash_name": hash, "marketable": 1,
                "tags": [{ "category": "item_class", "internal_name": item_class }],
            })
        };
        let asset = |class: &str, id: &str| json!({ "classid": class, "instanceid": "0", "assetid": id, "amount": "1" });
        let packs = sort_packs(
            &[asset("1", "10"), asset("1", "11"), asset("2", "20")],
            &[
                description("1", PACK_ITEM_TYPE, "440-Half-Life - 2 Booster Pack"),
                description("2", "item_class_2", "440-Some Card"),
            ],
        );
        assert_eq!(packs.len(), 1);
        assert_eq!(
            (packs[0].app_id, packs[0].name.as_str()),
            (440, "Half-Life - 2")
        );
        assert_eq!(packs[0].asset_ids, ["10", "11"]);
    }

    #[test]
    fn reads_the_cards_from_a_pack() {
        let body = r#"{"success":1,"rgItems":[{"name":"A &amp; B","image":"https://x/1","series":1,"foil":false},{"name":"C","image":"https://x/2","foil":true}]}"#;
        let Outcome::Done(Opened { cards }) = parse_opened(200, body) else {
            panic!("not opened")
        };
        assert_eq!((cards[0].name.as_str(), cards[0].foil), ("A & B", false));
        assert!(cards[1].foil);
        for body in [r#"{"success":2}"#, r#"{"success":1,"rgItems":[]}"#, ""] {
            assert!(matches!(parse_opened(200, body), Outcome::Failed { .. }));
        }
    }
}
