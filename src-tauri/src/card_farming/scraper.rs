//! Card-drop scraping via cookie-authenticated requests to `steamcommunity.com` - a plain
//! `reqwest` client, not the session-acquisition webview's own cookie jar (see
//! `steam_community::session`'s doc comment on why the literal cookie values matter here).

use regex::Regex;
use scraper::selectable::Selectable;
use scraper::{Html, Selector};

use crate::error::{AppError, AppResult};
use crate::steam_community::badge_pages;

use super::{GameWithDrops, SteamCookies};

/// Extracts "N.N hrs on record" from a `.badge_title_stats_playtime` element - generic over
/// `Html`/`ElementRef` via `scraper::Selectable` since this runs scoped to a single `.badge_row`
/// (one row per game on the account's badge overview pages).
fn extract_playtime_hours<'a>(root: impl Selectable<'a>) -> f32 {
    let selector = Selector::parse(".badge_title_stats_playtime").unwrap();
    let Some(text) = root
        .select(&selector)
        .next()
        .map(|e| e.text().collect::<String>().trim().to_string())
    else {
        return 0.0;
    };
    if text.is_empty() {
        return 0.0;
    }

    let regex = Regex::new(r"([\d.]+)\s*hrs? on record").unwrap();
    regex
        .captures(&text)
        .and_then(|cap| cap[1].parse::<f32>().ok())
        .unwrap_or(0.0)
}

fn parse_games_with_drops(html: &str) -> Vec<GameWithDrops> {
    let document = Html::parse_document(html);
    let badge_row_selector = Selector::parse(".badge_row").unwrap();
    let progress_info_bold_selector = Selector::parse(".progress_info_bold").unwrap();
    let badge_title_selector = Selector::parse(".badge_title").unwrap();
    let app_link_selector = Selector::parse(".btn_green_white_innerfade").unwrap();
    let regex = Regex::new(r"(\d+)\s+card\s+drop(?:s)?\s+remaining").unwrap();

    let mut games = Vec::new();
    for badge_row in document.select(&badge_row_selector) {
        let Some(progress_info) = badge_row.select(&progress_info_bold_selector).next() else {
            continue;
        };
        let progress_text = progress_info.text().collect::<String>();
        let Some(captures) = regex.captures(&progress_text) else {
            continue;
        };
        let Some(remaining) = captures[1].parse::<u32>().ok() else {
            continue;
        };

        // `steam://run/{appId}` is the only place a game's app id appears on this page - skip the
        // row entirely if it's missing or unparseable rather than fabricating a placeholder id.
        let Some(app_id) = badge_row
            .select(&app_link_selector)
            .next()
            .and_then(|e| e.value().attr("href"))
            .and_then(|href| href.strip_prefix("steam://run/"))
            .and_then(|id| id.trim_end_matches('/').parse::<u32>().ok())
        else {
            continue;
        };

        let name = badge_row
            .select(&badge_title_selector)
            .next()
            .map(|e| e.text().collect::<String>().trim().to_string())
            .unwrap_or_default();
        let name = name.replace("View details", "").trim().to_string();

        let playtime_hours = extract_playtime_hours(badge_row);

        games.push(GameWithDrops {
            app_id,
            name,
            remaining,
            playtime_hours,
        });
    }
    games
}

/// Every owned game with at least one card drop remaining, scraped from the account's badge
/// overview pages. Fetching (pagination, session-expiry and Family View detection, the
/// error-page check) is shared with the badge crafter - see
/// `steam_community::badge_pages::fetch_overview_pages`, whose all-or-nothing behaviour matters
/// here in particular: the farming cycle treats "missing from the scrape" as "drops exhausted", so
/// a partial result would end farming for every game on a skipped page.
pub async fn get_games_with_drops(
    steam_id: &str,
    cookies: &SteamCookies,
) -> AppResult<Vec<GameWithDrops>> {
    let pages = badge_pages::fetch_overview_pages(
        steam_id,
        cookies,
        "card farming",
        AppError::CardFarmingScrapeFailed,
    )
    .await?;
    let games: Vec<GameWithDrops> = pages
        .iter()
        .flat_map(|html| parse_games_with_drops(html))
        .collect();
    tracing::debug!(
        steam_id,
        pages = pages.len(),
        matches = games.len(),
        "card farming: scraped badge overview pages"
    );
    Ok(games)
}
