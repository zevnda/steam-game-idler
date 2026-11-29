//! Fetching the account's badge overview pages (`/profiles/{id}/badges/`), shared by every feature
//! that reads them: `card_farming::scraper` (which games still have card drops) and
//! `inventory::badges` (which badges are ready to craft). Both need the same pagination, the same
//! session-expiry / Family View detection on page 1 and the same "is this really a badge page"
//! check, so that lives here once and each feature only parses the HTML it gets back.

use futures::future::join_all;
use scraper::{Html, Selector};

use super::session::{is_family_view_blocked, is_session_revoked};
use super::{cookie_header, steam_client, SteamCookies};
use crate::error::{AppError, AppResult};

/// Whether `html` is a real badge overview page rather than an error/throttle page served in its
/// place - every real one (even an account with no badges at all, or a page number past the last
/// one, which Steam clamps) carries exactly one `.badges_sheet` container, confirmed live
/// (2026-10-28). Steam Community under load can answer with a generic "An error was encountered"
/// page, sometimes even as HTTP 200, which has no `.badge_row`s either - without this check that
/// page parses as "nothing here", which card farming would read as every active game's drops being
/// exhausted at once (seen in a real user log: 32 games "exhausted" in the same instant, all still
/// listed with drops by the very next scrape).
pub(crate) fn is_badge_page(html: &str) -> bool {
    let document = Html::parse_document(html);
    let badges_sheet_selector = Selector::parse(".badges_sheet").unwrap();
    document.select(&badges_sheet_selector).next().is_some()
}

fn detect_max_page(html: &str) -> usize {
    let document = Html::parse_document(html);
    let page_links_selector = Selector::parse(".pageLinks").unwrap();
    let pagelink_selector = Selector::parse(".pagelink").unwrap();
    document
        .select(&page_links_selector)
        .next()
        .map(|page_links| {
            page_links
                .select(&pagelink_selector)
                .filter_map(|link| link.text().next()?.trim().parse::<usize>().ok())
                .max()
                .unwrap_or(1)
        })
        .unwrap_or(1)
}

fn page_url(steam_id: &str, page: usize) -> String {
    format!("https://steamcommunity.com/profiles/{steam_id}/badges/?l=english&sort=p&p={page}")
}

/// Fetches one badge overview page (2 onward) - any request failure, non-2xx status, or
/// non-badge-page body fails the whole fetch (see [`fetch_overview_pages`]'s doc comment).
async fn fetch_page(
    client: &reqwest::Client,
    steam_id: &str,
    cookie_value: &str,
    page: usize,
    feature: &'static str,
    scrape_error: fn(String) -> AppError,
) -> AppResult<String> {
    let response = client
        .get(page_url(steam_id, page))
        .header("Cookie", cookie_value)
        .send()
        .await
        .map_err(|e| {
            tracing::warn!(steam_id, page, feature, error = %e, "badge overview page request failed");
            scrape_error(e.to_string())
        })?;
    let status = response.status();
    if !status.is_success() {
        tracing::warn!(steam_id, page, feature, %status, "badge overview page returned an error status");
        return Err(scrape_error(format!("page {page}: HTTP {status}")));
    }
    let html = response.text().await.map_err(|e| {
        tracing::warn!(steam_id, page, feature, error = %e, "badge overview page response failed to read");
        scrape_error(e.to_string())
    })?;
    if !is_badge_page(&html) {
        tracing::warn!(
            steam_id,
            page,
            feature,
            html_len = html.len(),
            "badge overview page was not a badge page"
        );
        return Err(scrape_error(format!("page {page}: not a badge page")));
    }
    Ok(html)
}

/// The raw HTML of every badge overview page for `steam_id` (page 1 first, to discover the real
/// page count, then the rest concurrently). `feature` only labels log lines; `scrape_error` builds
/// the caller's own error variant for a transient scrape failure.
///
/// **All-or-nothing**: any page's request failure, non-2xx status, or non-badge-page body (see
/// [`is_badge_page`]) fails the whole call rather than returning a partial set. A partial set isn't
/// a harmless degradation for either caller - card farming treats "missing from the scrape" as
/// "drops exhausted", and the badge crafter would silently leave out every craftable badge on a
/// skipped page. Page 1 additionally errors with `AppError::SteamCommunitySessionExpired` if the
/// session turns out to be dead (see `is_session_revoked`) or `AppError::FamilyViewRestricted` if
/// Family View blocks it, so callers can tell those permanent failures apart from a transient one.
pub(crate) async fn fetch_overview_pages(
    steam_id: &str,
    cookies: &SteamCookies,
    feature: &'static str,
    scrape_error: fn(String) -> AppError,
) -> AppResult<Vec<String>> {
    let client = steam_client().map_err(|e| scrape_error(e.to_string()))?;
    let cookie_value = cookie_header(steam_id, cookies);

    let first_page_response = client
        .get(page_url(steam_id, 1))
        .header("Cookie", cookie_value.clone())
        .send()
        .await
        .map_err(|e| {
            tracing::warn!(steam_id, feature, error = %e, "badge overview page 1 request failed");
            scrape_error(e.to_string())
        })?;

    // Checked only on page 1: if the session is dead it's dead account-wide, so there's no need
    // to repeat this per page.
    if is_session_revoked(&first_page_response) {
        return Err(AppError::SteamCommunitySessionExpired(steam_id.to_string()));
    }
    let status = first_page_response.status();

    let first_page_html = first_page_response.text().await.map_err(|e| {
        tracing::warn!(steam_id, feature, error = %e, "badge overview page 1 response failed to read");
        scrape_error(e.to_string())
    })?;

    // Before the generic status check - the Family View gate is itself a 403, and needs its own
    // error so the frontend can explain it.
    if is_family_view_blocked(status, &first_page_html) {
        tracing::warn!(steam_id, feature, "badge overview blocked by Family View");
        return Err(AppError::FamilyViewRestricted(steam_id.to_string()));
    }
    if !status.is_success() {
        tracing::warn!(steam_id, feature, %status, "badge overview page 1 returned an error status");
        return Err(scrape_error(format!("page 1: HTTP {status}")));
    }
    if !is_badge_page(&first_page_html) {
        tracing::warn!(
            steam_id,
            feature,
            html_len = first_page_html.len(),
            "badge overview page 1 was not a badge page"
        );
        return Err(scrape_error("page 1: not a badge page".to_string()));
    }

    let max_page = detect_max_page(&first_page_html);
    tracing::debug!(
        steam_id,
        feature,
        max_page,
        html_len = first_page_html.len(),
        "fetched badge overview page 1"
    );

    let mut pages = vec![first_page_html];
    if max_page > 1 {
        let remaining = (2..=max_page).map(|page| {
            fetch_page(
                &client,
                steam_id,
                &cookie_value,
                page,
                feature,
                scrape_error,
            )
        });
        for page in join_all(remaining).await {
            pages.push(page?);
        }
    }
    Ok(pages)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn is_badge_page_accepts_a_real_badge_sheet_even_with_no_rows() {
        assert!(is_badge_page(
            r#"<html><body><div class="badges_sheet"></div></body></html>"#
        ));
    }

    #[test]
    fn is_badge_page_rejects_a_steam_error_page() {
        assert!(!is_badge_page(
            r#"<html><head><title>Steam Community :: Error</title></head><body><h3>An error was encountered while processing your request:</h3></body></html>"#
        ));
    }

    #[test]
    fn detect_max_page_reads_the_highest_page_link() {
        let html =
            r#"<div class="pageLinks"><a class="pagelink">2</a><a class="pagelink">3</a></div>"#;
        assert_eq!(detect_max_page(html), 3);
        assert_eq!(detect_max_page("<div></div>"), 1);
    }
}
