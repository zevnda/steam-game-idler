//! Badge crafting: finding which game badges are ready to craft and crafting them.
//!
//! Everything here goes through the same Steam Community web session as the rest of `inventory`
//! (cookies from `steam_community::session::resolve`), so it works identically in both sign-in
//! modes - Steam itself does the crafting, the same request its own "Craft Badge" button sends.
//!
//! - **Scan** ([`scan_craftable_badges`]): the badge overview pages mark every craftable badge with
//!   a "Craft" button (`a.badge_craft_button`, `?border=1` on its href for foil). Those rows say a
//!   full set exists but not how many - so each candidate's `/gamecards/{appid}/` page is read for
//!   the per-card copy counts ("(2)" next to each owned card) and the current level. Craftable
//!   levels = the fewest copies of any card in the set, capped by the levels left to the maximum.
//! - **Craft** ([`craft_badges`]): one game at a time, paced, each re-checked against a fresh
//!   gamecards read immediately before crafting (so a card sold since the scan turns into a
//!   "set incomplete" skip, not a failed request, and re-running a finished batch does nothing).
//!   A craft counts only when Steam's reply says so (`success == 1` with a `Badge` object - the
//!   same check Steam's own `badges.js` / ASFEnhance use). Rate limits and server errors are
//!   retried with a growing wait; a run that stays rate-limited stops and reports the rest as
//!   skipped instead of hammering Steam.
//!
//! The free/Pro split ("craft one" free, "craft all" Gamer) is frontend-only like every other gate
//! in this app - a single craft is just this same command with one entry.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, LazyLock, Mutex as StdMutex};
use std::time::Duration;

use regex::Regex;
use scraper::{ElementRef, Html, Selector};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Emitter};

use crate::error::{AppError, AppResult};
use crate::history::{self, Counts};
use crate::steam_community::session::is_session_revoked;
use crate::steam_community::{badge_pages, cookie_header, steam_client, SteamCookies};

pub const BADGE_SCAN_PROGRESS_EVENT: &str = "badge-scan-progress";
pub const BADGE_CRAFT_PROGRESS_EVENT: &str = "badge-craft-progress";

/// Steam's level caps: a regular game badge goes to 5, a foil badge has a single level.
const REGULAR_MAX_LEVEL: u32 = 5;
const FOIL_MAX_LEVEL: u32 = 1;

/// Pause between reading one game's gamecards page and the next during a scan.
const SCAN_PAGE_DELAY: Duration = Duration::from_millis(1_500);
/// Pause between one game's craft and the next game's re-check. Steam publishes no limit for this
/// endpoint; ASFEnhance uses 0.8s, so this stays comfortably above that.
const CRAFT_DELAY: Duration = Duration::from_secs(3);
/// Retries for a rate-limited (429) or server-error (5xx) response, waiting 5s, 10s, 20s.
const MAX_RETRIES: u32 = 3;
const RETRY_BASE_DELAY_MS: u64 = 5_000;

/// One card in a badge's set, as shown on its gamecards page.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BadgeCard {
    pub name: String,
    pub image: String,
    /// Copies of this card in the inventory - 0 if not owned.
    pub quantity: u32,
}

/// A badge the account can craft right now.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CraftableBadge {
    pub app_id: u32,
    pub app_name: String,
    pub foil: bool,
    pub current_level: u32,
    pub max_level: u32,
    /// How many levels the owned cards cover, already capped at `max_level - current_level`.
    pub craftable_levels: u32,
    pub cards: Vec<BadgeCard>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BadgeScanResult {
    pub badges: Vec<CraftableBadge>,
    /// Games Steam marked craftable whose gamecards page couldn't be read - left out of `badges`
    /// rather than failing the whole scan.
    pub failed_app_ids: Vec<u32>,
}

/// One entry of a craft run: craft up to `levels` levels of this game's badge.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BadgeCraftRequest {
    pub app_id: u32,
    pub foil: bool,
    pub levels: u32,
}

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum BadgeCraftSkipReason {
    /// The re-check right before crafting found the set no longer complete (cards sold, traded or
    /// already crafted since the scan), or the badge already at its maximum level.
    NothingToCraft,
    /// Steam kept rate-limiting an earlier craft in this run, so the run stopped.
    RateLimited,
    /// The user cancelled the run before this game was reached.
    Cancelled,
}

#[derive(Debug, Clone, Serialize)]
#[serde(
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    tag = "status"
)]
pub enum BadgeCraftOutcome {
    Crafted { levels: u32, new_level: u32 },
    Skipped { reason: BadgeCraftSkipReason },
    Failed { message: String },
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BadgeCraftResult {
    pub app_id: u32,
    pub foil: bool,
    pub outcome: BadgeCraftOutcome,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BadgeCraftSummary {
    pub results: Vec<BadgeCraftResult>,
}

/// Running craft runs, keyed by SteamID64 - lets [`cancel_craft`] reach a run in progress and stops
/// a second run for the same account starting while one is going (two runs racing over the same
/// cards would each see the set as complete).
static ACTIVE_RUNS: LazyLock<StdMutex<HashMap<String, Arc<AtomicBool>>>> =
    LazyLock::new(|| StdMutex::new(HashMap::new()));

/// Removes the account's entry from [`ACTIVE_RUNS`] when the run ends, however it ends.
struct ActiveRunGuard {
    steam_id: String,
}

impl Drop for ActiveRunGuard {
    fn drop(&mut self) {
        if let Ok(mut runs) = ACTIVE_RUNS.lock() {
            runs.remove(&self.steam_id);
        }
    }
}

fn max_level(foil: bool) -> u32 {
    if foil {
        FOIL_MAX_LEVEL
    } else {
        REGULAR_MAX_LEVEL
    }
}

fn gamecards_url(steam_id: &str, app_id: u32, foil: bool) -> String {
    let border = if foil { "&border=1" } else { "" };
    format!("https://steamcommunity.com/profiles/{steam_id}/gamecards/{app_id}/?l=english{border}")
}

fn element_text(element: ElementRef) -> String {
    element
        .text()
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

/// A craftable badge as listed on a badge overview page, before its gamecards page is read.
#[derive(Debug, Clone, PartialEq)]
struct CraftCandidate {
    app_id: u32,
    foil: bool,
    app_name: String,
}

/// Every row on one badge overview page that carries Steam's "Craft" button.
fn parse_craft_candidates(html: &str) -> Vec<CraftCandidate> {
    let document = Html::parse_document(html);
    let row_selector = Selector::parse(".badge_row").unwrap();
    let craft_button_selector = Selector::parse("a.badge_craft_button").unwrap();
    let title_selector = Selector::parse(".badge_title").unwrap();
    let details_selector = Selector::parse(".badge_view_details").unwrap();
    let app_id_regex = Regex::new(r"/gamecards/(\d+)").unwrap();

    let mut candidates = Vec::new();
    for row in document.select(&row_selector) {
        let Some(href) = row
            .select(&craft_button_selector)
            .next()
            .and_then(|button| button.value().attr("href"))
        else {
            continue;
        };
        let Some(app_id) = app_id_regex
            .captures(href)
            .and_then(|captures| captures[1].parse::<u32>().ok())
        else {
            continue;
        };
        // The title cell also holds a "View details" label - drop it so only the game name remains.
        let app_name = row
            .select(&title_selector)
            .next()
            .map(|title| {
                let full = element_text(title);
                match title.select(&details_selector).next() {
                    Some(details) => full.replace(&element_text(details), "").trim().to_string(),
                    None => full,
                }
            })
            .unwrap_or_default();
        candidates.push(CraftCandidate {
            app_id,
            foil: href.contains("border=1"),
            app_name,
        });
    }
    candidates
}

/// What a gamecards page says about one badge.
#[derive(Debug, Clone, PartialEq)]
struct GamecardsDetail {
    current_level: u32,
    cards: Vec<BadgeCardOwned>,
}

#[derive(Debug, Clone, PartialEq)]
struct BadgeCardOwned {
    name: String,
    image: String,
    quantity: u32,
}

impl GamecardsDetail {
    /// Complete sets owned - the fewest copies of any card in the set.
    fn complete_sets(&self) -> u32 {
        self.cards
            .iter()
            .map(|card| card.quantity)
            .min()
            .unwrap_or(0)
    }

    fn craftable_levels(&self, foil: bool) -> u32 {
        let remaining = max_level(foil).saturating_sub(self.current_level);
        self.complete_sets().min(remaining)
    }
}

/// Parses a gamecards page, or `None` if it isn't one (an error/throttle page served in its place -
/// every real one has a `.badge_card_set_cards` block). Treating that as "no cards owned" would turn
/// a transient Steam hiccup into a silent "set incomplete" skip.
fn parse_gamecards(html: &str) -> Option<GamecardsDetail> {
    let document = Html::parse_document(html);
    let set_selector = Selector::parse(".badge_card_set_cards").unwrap();
    let card_selector = Selector::parse(".badge_card_set_card").unwrap();
    let qty_selector = Selector::parse(".badge_card_set_text_qty").unwrap();
    let title_selector = Selector::parse(".badge_card_set_title").unwrap();
    let image_selector = Selector::parse("img.gamecard").unwrap();
    let level_selector = Selector::parse(".badge_current .badge_info_description").unwrap();
    let qty_regex = Regex::new(r"\((\d+)\)").unwrap();
    let level_regex = Regex::new(r"Level (\d+)").unwrap();

    let set = document.select(&set_selector).next()?;

    let cards = set
        .select(&card_selector)
        .map(|card| {
            let qty_element = card.select(&qty_selector).next();
            let quantity = qty_element
                .and_then(|qty| {
                    qty_regex
                        .captures(&element_text(qty))
                        .and_then(|captures| captures[1].parse::<u32>().ok())
                })
                .unwrap_or(0);
            // The title cell holds both the "(2)" quantity and the card name.
            let name = card
                .select(&title_selector)
                .next()
                .map(|title| {
                    let full = element_text(title);
                    match qty_element {
                        Some(qty) => full.replace(&element_text(qty), "").trim().to_string(),
                        None => full,
                    }
                })
                .unwrap_or_default();
            let image = card
                .select(&image_selector)
                .next()
                .and_then(|img| img.value().attr("src"))
                .unwrap_or_default()
                .to_string();
            BadgeCardOwned {
                name,
                image,
                quantity,
            }
        })
        .collect::<Vec<_>>();

    // No badge yet has no "Level N" line at all.
    let current_level = document
        .select(&level_selector)
        .next()
        .and_then(|description| {
            level_regex
                .captures(&element_text(description))
                .and_then(|captures| captures[1].parse::<u32>().ok())
        })
        .unwrap_or(0);

    Some(GamecardsDetail {
        current_level,
        cards,
    })
}

/// Fetches and parses one gamecards page. A session that died mid-run surfaces as
/// `SteamCommunitySessionExpired` (permanent - the caller stops); anything else is a per-game
/// `BadgeScanFailed` the caller can skip past.
async fn fetch_gamecards(
    client: &reqwest::Client,
    steam_id: &str,
    cookie_value: &str,
    app_id: u32,
    foil: bool,
) -> AppResult<GamecardsDetail> {
    let response = client
        .get(gamecards_url(steam_id, app_id, foil))
        .header("Cookie", cookie_value)
        .send()
        .await
        .map_err(|e| AppError::BadgeScanFailed(e.to_string()))?;
    if is_session_revoked(&response) {
        return Err(AppError::SteamCommunitySessionExpired(steam_id.to_string()));
    }
    let status = response.status();
    if !status.is_success() {
        return Err(AppError::BadgeScanFailed(format!("HTTP {status}")));
    }
    let html = response
        .text()
        .await
        .map_err(|e| AppError::BadgeScanFailed(e.to_string()))?;
    parse_gamecards(&html)
        .ok_or_else(|| AppError::BadgeScanFailed("not a gamecards page".to_string()))
}

fn emit_progress(app_handle: &AppHandle, event: &str, steam_id: &str, done: usize, total: usize) {
    let _ = app_handle.emit(
        event,
        serde_json::json!({ "steamId": steam_id, "done": done, "total": total }),
    );
}

/// Every badge the account can craft right now, with its cards and craftable level count.
pub async fn scan_craftable_badges(
    app_handle: &AppHandle,
    steam_id: &str,
    cookies: &SteamCookies,
) -> AppResult<BadgeScanResult> {
    let pages = badge_pages::fetch_overview_pages(
        steam_id,
        cookies,
        "badge crafting",
        AppError::BadgeScanFailed,
    )
    .await?;
    let candidates: Vec<CraftCandidate> = pages
        .iter()
        .flat_map(|html| parse_craft_candidates(html))
        .collect();
    tracing::info!(
        steam_id,
        candidates = candidates.len(),
        "badge crafting: found badges marked craftable"
    );

    let client = steam_client().map_err(|e| AppError::BadgeScanFailed(e.to_string()))?;
    let cookie_value = cookie_header(steam_id, cookies);
    let total = candidates.len();
    let mut badges = Vec::with_capacity(total);
    let mut failed_app_ids = Vec::new();

    emit_progress(app_handle, BADGE_SCAN_PROGRESS_EVENT, steam_id, 0, total);
    for (index, candidate) in candidates.into_iter().enumerate() {
        if index > 0 {
            tokio::time::sleep(SCAN_PAGE_DELAY).await;
        }
        match fetch_gamecards(
            &client,
            steam_id,
            &cookie_value,
            candidate.app_id,
            candidate.foil,
        )
        .await
        {
            Ok(detail) => {
                let craftable_levels = detail.craftable_levels(candidate.foil);
                if craftable_levels == 0 {
                    // Steam showed a Craft button but the counts say otherwise (e.g. cards moved
                    // between the two reads) - nothing to offer.
                    tracing::warn!(
                        steam_id,
                        app_id = candidate.app_id,
                        foil = candidate.foil,
                        "badge crafting: badge marked craftable but no complete set found"
                    );
                } else {
                    badges.push(CraftableBadge {
                        app_id: candidate.app_id,
                        app_name: candidate.app_name,
                        foil: candidate.foil,
                        current_level: detail.current_level,
                        max_level: max_level(candidate.foil),
                        craftable_levels,
                        cards: detail
                            .cards
                            .into_iter()
                            .map(|card| BadgeCard {
                                name: card.name,
                                image: card.image,
                                quantity: card.quantity,
                            })
                            .collect(),
                    });
                }
            }
            Err(error @ AppError::SteamCommunitySessionExpired(_)) => return Err(error),
            Err(error) => {
                tracing::warn!(
                    steam_id,
                    app_id = candidate.app_id,
                    foil = candidate.foil,
                    error = %error,
                    "badge crafting: failed to read gamecards page, skipping"
                );
                failed_app_ids.push(candidate.app_id);
            }
        }
        emit_progress(
            app_handle,
            BADGE_SCAN_PROGRESS_EVENT,
            steam_id,
            index + 1,
            total,
        );
    }

    tracing::info!(
        steam_id,
        craftable = badges.len(),
        failed = failed_app_ids.len(),
        "badge crafting: scan finished"
    );
    Ok(BadgeScanResult {
        badges,
        failed_app_ids,
    })
}

/// What one craft request came back with.
enum CraftAttempt {
    Crafted,
    RateLimited,
    Rejected(String),
}

/// Sends one craft request, retrying a rate limit or server error with a growing wait.
async fn send_craft(
    client: &reqwest::Client,
    steam_id: &str,
    cookies: &SteamCookies,
    request: &BadgeCraftRequest,
    levels: u32,
) -> AppResult<CraftAttempt> {
    let cookie_value = cookie_header(steam_id, cookies);
    let url = format!("https://steamcommunity.com/profiles/{steam_id}/ajaxcraftbadge/");
    let form = [
        ("appid", request.app_id.to_string()),
        ("series", "1".to_string()),
        (
            "border_color",
            if request.foil { "1" } else { "0" }.to_string(),
        ),
        ("levels", levels.to_string()),
        ("sessionid", cookies.sid.clone()),
    ];

    let mut retry = 0;
    loop {
        let result = client
            .post(&url)
            .header("Cookie", &cookie_value)
            .header("Origin", "https://steamcommunity.com")
            .header(
                "Referer",
                gamecards_url(steam_id, request.app_id, request.foil),
            )
            .form(&form)
            .send()
            .await;

        let retryable = match &result {
            Err(_) => true,
            Ok(response) => {
                response.status().as_u16() == 429 || response.status().is_server_error()
            }
        };
        if retryable {
            if retry >= MAX_RETRIES {
                return Ok(match result {
                    Ok(response) if response.status().as_u16() == 429 => CraftAttempt::RateLimited,
                    Ok(response) => CraftAttempt::Rejected(format!("HTTP {}", response.status())),
                    Err(e) => CraftAttempt::Rejected(e.to_string()),
                });
            }
            let wait = Duration::from_millis(RETRY_BASE_DELAY_MS * (1 << retry));
            tracing::warn!(
                steam_id,
                app_id = request.app_id,
                retry = retry + 1,
                wait_secs = wait.as_secs(),
                "badge crafting: craft request rate limited or failed, retrying"
            );
            retry += 1;
            tokio::time::sleep(wait).await;
            continue;
        }

        let response = result.expect("non-retryable result is always Ok");
        if is_session_revoked(&response) {
            return Err(AppError::SteamCommunitySessionExpired(steam_id.to_string()));
        }
        let status = response.status();
        let body = response.text().await.unwrap_or_default();
        let json: Value = serde_json::from_str(&body).unwrap_or(Value::Null);
        // Steam's own badges.js treats a reply carrying a `Badge` object as crafted; the `success`
        // EResult (1 = OK) is what ASFEnhance checks. Require both.
        let success = json["success"].as_i64();
        if success == Some(1) && json.get("Badge").is_some_and(|badge| !badge.is_null()) {
            return Ok(CraftAttempt::Crafted);
        }
        return Ok(CraftAttempt::Rejected(match success {
            Some(code) => format!("Steam returned result {code}"),
            None => format!("unexpected response (HTTP {status})"),
        }));
    }
}

/// Crafts each requested badge in turn. Per-game problems become that game's result and the run
/// continues; only a dead session (or a second run for the same account) fails the whole call.
pub async fn craft_badges(
    app_handle: &AppHandle,
    steam_id: &str,
    cookies: &SteamCookies,
    requests: Vec<BadgeCraftRequest>,
) -> AppResult<BadgeCraftSummary> {
    let cancel_flag = Arc::new(AtomicBool::new(false));
    {
        let mut runs = ACTIVE_RUNS
            .lock()
            .map_err(|_| AppError::BadgeCraftRunning)?;
        if runs.contains_key(steam_id) {
            return Err(AppError::BadgeCraftRunning);
        }
        runs.insert(steam_id.to_string(), cancel_flag.clone());
    }
    let _guard = ActiveRunGuard {
        steam_id: steam_id.to_string(),
    };

    let client = steam_client().map_err(|e| AppError::BadgeScanFailed(e.to_string()))?;
    let cookie_value = cookie_header(steam_id, cookies);
    let total = requests.len();
    let mut results = Vec::with_capacity(total);
    let mut stop_reason: Option<BadgeCraftSkipReason> = None;

    tracing::info!(steam_id, total, "badge crafting: run started");
    emit_progress(app_handle, BADGE_CRAFT_PROGRESS_EVENT, steam_id, 0, total);

    for (index, request) in requests.into_iter().enumerate() {
        if stop_reason.is_none() && cancel_flag.load(Ordering::Relaxed) {
            stop_reason = Some(BadgeCraftSkipReason::Cancelled);
        }
        if let Some(reason) = stop_reason {
            results.push(BadgeCraftResult {
                app_id: request.app_id,
                foil: request.foil,
                outcome: BadgeCraftOutcome::Skipped { reason },
            });
            emit_progress(
                app_handle,
                BADGE_CRAFT_PROGRESS_EVENT,
                steam_id,
                index + 1,
                total,
            );
            continue;
        }
        if index > 0 {
            tokio::time::sleep(CRAFT_DELAY).await;
        }

        let outcome = match fetch_gamecards(
            &client,
            steam_id,
            &cookie_value,
            request.app_id,
            request.foil,
        )
        .await
        {
            Err(error @ AppError::SteamCommunitySessionExpired(_)) => return Err(error),
            Err(error) => {
                tracing::warn!(
                    steam_id,
                    app_id = request.app_id,
                    error = %error,
                    "badge crafting: re-check before crafting failed"
                );
                BadgeCraftOutcome::Failed {
                    message: error.to_string(),
                }
            }
            Ok(detail) => {
                let levels = request.levels.min(detail.craftable_levels(request.foil));
                if levels == 0 {
                    tracing::info!(
                        steam_id,
                        app_id = request.app_id,
                        foil = request.foil,
                        "badge crafting: nothing to craft any more, skipping"
                    );
                    BadgeCraftOutcome::Skipped {
                        reason: BadgeCraftSkipReason::NothingToCraft,
                    }
                } else {
                    match send_craft(&client, steam_id, cookies, &request, levels).await? {
                        CraftAttempt::Crafted => {
                            let new_level = detail.current_level + levels;
                            tracing::info!(
                                steam_id,
                                app_id = request.app_id,
                                foil = request.foil,
                                levels,
                                new_level,
                                "badge crafting: crafted badge"
                            );
                            let counts = Counts {
                                badges: levels.into(),
                                ..Default::default()
                            };
                            history::record(app_handle, steam_id, Some(request.app_id), counts);
                            BadgeCraftOutcome::Crafted { levels, new_level }
                        }
                        CraftAttempt::RateLimited => {
                            tracing::warn!(
                                steam_id,
                                app_id = request.app_id,
                                "badge crafting: still rate limited after retries, stopping run"
                            );
                            stop_reason = Some(BadgeCraftSkipReason::RateLimited);
                            BadgeCraftOutcome::Skipped {
                                reason: BadgeCraftSkipReason::RateLimited,
                            }
                        }
                        CraftAttempt::Rejected(message) => {
                            tracing::warn!(
                                steam_id,
                                app_id = request.app_id,
                                foil = request.foil,
                                %message,
                                "badge crafting: craft failed"
                            );
                            BadgeCraftOutcome::Failed { message }
                        }
                    }
                }
            }
        };

        results.push(BadgeCraftResult {
            app_id: request.app_id,
            foil: request.foil,
            outcome,
        });
        emit_progress(
            app_handle,
            BADGE_CRAFT_PROGRESS_EVENT,
            steam_id,
            index + 1,
            total,
        );
    }

    let crafted = results
        .iter()
        .filter(|result| matches!(result.outcome, BadgeCraftOutcome::Crafted { .. }))
        .count();
    tracing::info!(
        steam_id,
        total,
        crafted,
        cancelled = matches!(stop_reason, Some(BadgeCraftSkipReason::Cancelled)),
        "badge crafting: run finished"
    );
    Ok(BadgeCraftSummary { results })
}

/// Asks the account's running craft run to stop before its next game. A no-op if none is running.
pub fn cancel_craft(steam_id: &str) {
    if let Ok(runs) = ACTIVE_RUNS.lock() {
        if let Some(flag) = runs.get(steam_id) {
            flag.store(true, Ordering::Relaxed);
            tracing::info!(steam_id, "badge crafting: cancel requested");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Trimmed from a real badge overview page (2026-11-30). The craft button markup is taken from
    // ASFEnhance's parser and Steam's own badge page, since no craftable badge was available to
    // capture live.
    const OVERVIEW_ROWS: &str = r#"
        <div class="badges_sheet">
          <div class="badge_row is_link">
            <a class="badge_row_overlay" href="https://steamcommunity.com/id/x/gamecards/494120/"></a>
            <div class="badge_title"> RX squad &nbsp;<span class="badge_view_details">View details</span></div>
            <div class="badge_progress_info"> 3 of 5 cards collected for next level </div>
          </div>
          <div class="badge_row is_link">
            <div class="badge_title"> Some Game <span class="badge_view_details">View details</span></div>
            <a class="badge_craft_button" href="https://steamcommunity.com/id/x/gamecards/1018850/">Ready</a>
          </div>
          <div class="badge_row is_link">
            <div class="badge_title"> Some Game <span class="badge_view_details">View details</span></div>
            <a class="badge_craft_button" href="https://steamcommunity.com/id/x/gamecards/1018850/?border=1">Ready</a>
          </div>
        </div>"#;

    fn gamecards_page(level_line: &str, quantities: &[Option<u32>]) -> String {
        let cards: String = quantities
            .iter()
            .enumerate()
            .map(|(i, qty)| {
                let (class, qty_html) = match qty {
                    Some(n) => ("owned", format!(r#"<div class="badge_card_set_text_qty">({n})</div>"#)),
                    None => ("unowned", String::new()),
                };
                format!(
                    r#"<div class="badge_card_set_card {class}">
                         <div class="game_card_ctn"><img class="gamecard" src="https://img/{i}.png"></div>
                         <div class="badge_card_set_text badge_card_set_title ellipsis">{qty_html} Card {i} <div></div></div>
                         <div class="badge_card_set_text ellipsis"> {n} of 5, Series 1 </div>
                       </div>"#,
                    n = i + 1
                )
            })
            .collect();
        format!(
            r#"<div class="badge_current"><div class="badge_info"><div class="badge_info_description">
                 <div class="badge_info_title">Medal</div>{level_line}</div></div></div>
               <div class="badge_card_set_cards">{cards}</div>"#
        )
    }

    #[test]
    fn overview_finds_only_rows_with_a_craft_button() {
        let candidates = parse_craft_candidates(OVERVIEW_ROWS);
        assert_eq!(
            candidates,
            vec![
                CraftCandidate {
                    app_id: 1018850,
                    foil: false,
                    app_name: "Some Game".to_string()
                },
                CraftCandidate {
                    app_id: 1018850,
                    foil: true,
                    app_name: "Some Game".to_string()
                },
            ]
        );
    }

    #[test]
    fn gamecards_reads_quantities_names_and_level() {
        let html = gamecards_page(
            "<div> Level 1, 100 XP </div>",
            &[Some(2), Some(3), Some(2), Some(4), Some(2)],
        );
        let detail = parse_gamecards(&html).expect("gamecards page");
        assert_eq!(detail.current_level, 1);
        assert_eq!(detail.cards.len(), 5);
        assert_eq!(detail.cards[1].name, "Card 1");
        assert_eq!(detail.cards[1].quantity, 3);
        assert_eq!(detail.cards[0].image, "https://img/0.png");
        assert_eq!(detail.complete_sets(), 2);
        assert_eq!(detail.craftable_levels(false), 2);
    }

    #[test]
    fn craftable_levels_cap_at_the_max_level() {
        let html = gamecards_page("<div> Level 4, 400 XP </div>", &[Some(3), Some(3), Some(3)]);
        let detail = parse_gamecards(&html).unwrap();
        assert_eq!(detail.craftable_levels(false), 1);
        // A foil badge has one level only.
        let html = gamecards_page("", &[Some(3), Some(3), Some(3)]);
        let detail = parse_gamecards(&html).unwrap();
        assert_eq!(detail.current_level, 0);
        assert_eq!(detail.craftable_levels(true), 1);
    }

    #[test]
    fn an_unowned_card_means_no_complete_set() {
        let html = gamecards_page("", &[Some(1), None, Some(2)]);
        let detail = parse_gamecards(&html).unwrap();
        assert_eq!(detail.cards[1].quantity, 0);
        assert_eq!(detail.craftable_levels(false), 0);
    }

    #[test]
    fn an_error_page_is_not_a_gamecards_page() {
        assert!(parse_gamecards(
            "<html><body><h3>An error was encountered while processing your request:</h3></body></html>"
        )
        .is_none());
    }
}
