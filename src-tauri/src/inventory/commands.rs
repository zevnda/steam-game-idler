use std::time::{Duration, Instant};

use crate::host::{AppHandle, State};
use tokio::sync::Mutex;

use crate::error::{AppError, AppResult};
use crate::games::commands::{resolve_steam_id, GamesAccount};
use crate::history::{self, Counts};
use crate::steam_agent::AgentManager;
use crate::steam_community::{session, SteamCookies};

use super::badge_exclusions::{self, BadgeKey};
use super::badges::{self, BadgeCraftRequest, BadgeCraftSummary, BadgeScanResult};
use super::booster_list::{self, BoosterList};
use super::boosters::{
    self, BoosterGames, BoosterPacks, MakeRequest, MakeResult, OpenRequest, OpenResult,
};
use super::currency;
use super::gems::{
    self, Exchange, GemInventory, TurnInRequest, TurnInResult, ValueLookup, ValueRequest,
};
use super::{
    cache, market, scraper, settings, InventoryItem, ListItemsResult, PriceData,
    RemoveListingsResult,
};
use settings::InventorySettings;

/// Cookies for market prices, kept for a while because a bulk sale asks for one per item, and getting
/// them takes a request of its own. Only for somebody who isn't in their wallet's country.
static MARKET_SESSION: Mutex<Option<(String, Instant, SteamCookies)>> = Mutex::const_new(None);
const MARKET_SESSION_AGE: Duration = Duration::from_secs(10 * 60);

/// Fetches `account`'s full marketable inventory (trading cards + badge-eligible backgrounds/
/// emoticons/boosters/sale items), enriches each item with its game's badge level via the Steam Web
/// API, and caches the result keyed by the account's resolved SteamID64. `manual_cookies` behaves
/// exactly like `card_farming::commands::get_drops_remaining`'s - omit it to resolve cookies
/// automatically for the account's sign-in mode (expected to be gated behind `hasGamerAccess` once
/// a frontend exists for this feature), or supply a manually-pasted set to skip that resolution
/// entirely (the casual/free-tier path, always available regardless of tier). `api_key` is an
/// explicit Steam Web API key override; omit to use the embedded build key (see
/// `steam_web_api::resolve_api_key`).
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_inventory(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    manual_cookies: Option<SteamCookies>,
    api_key: Option<String>,
) -> AppResult<Vec<InventoryItem>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let cookies = session::resolve(
        &app_handle,
        &agent_manager,
        &account,
        &steam_id,
        manual_cookies,
    )
    .await?;
    // The wallet has the fees for `get_seller_amount`. For its currency, this is the first moment it can
    // be known in local mode, and a second try in agent mode.
    let (items, wallet) = tokio::join!(
        scraper::fetch_inventory_items(&steam_id, &cookies, api_key),
        market::fetch_wallet(&steam_id, &cookies),
    );
    let items = items?;
    if let Some(code) = wallet.and_then(|wallet| wallet.currency) {
        currency::adopt(&app_handle, &steam_id, code).await?;
    }
    cache::write(&app_handle, &steam_id, &items)?;
    tracing::info!(steam_id, count = items.len(), "fetched inventory");
    Ok(items)
}

/// Reads back the last cached inventory for `steam_id` without hitting the network - an empty list
/// if nothing has been cached yet (not an error, same convention `get_owned_games_cache` already
/// uses).
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_inventory_cache(
    app_handle: AppHandle,
    steam_id: String,
) -> AppResult<Vec<InventoryItem>> {
    let currency = settings::get(&app_handle, &steam_id).await?.currency;
    Ok(without_other_prices(
        cache::read(&app_handle, &steam_id)?,
        &currency,
    ))
}

/// Drops saved prices in another currency than the account's now, so nothing is listed by them.
fn without_other_prices(mut items: Vec<InventoryItem>, currency: &str) -> Vec<InventoryItem> {
    for item in &mut items {
        item.price_data.take_if(|price| price.currency != currency);
    }
    items
}

#[cfg_attr(feature = "desktop", tauri::command)]
pub fn delete_inventory_cache(app_handle: AppHandle, steam_id: String) -> AppResult<()> {
    cache::delete(&app_handle, &steam_id)
}

/// The current market order-book snapshot for one item, by its `market_hash_name`, in the account's
/// currency. `manual_cookies` behaves exactly like [`get_inventory`]'s, but is only used by someone
/// who isn't in their wallet's country (see `market::get_item_price`). A rate-limited response (HTTP 429, retried up
/// to 3 times first) surfaces as the dedicated `market_price_rate_limited` code rather than the
/// generic fetch-failed one, so the frontend can special-case it (e.g. a distinct "try again in a
/// moment" message) the same way `main`'s frontend already does.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_item_price(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    manual_cookies: Option<SteamCookies>,
    market_hash_name: String,
) -> AppResult<PriceData> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let wanted = settings::get(&app_handle, &steam_id).await?.currency;

    let mut session = MARKET_SESSION.lock().await;
    session.take_if(|(owner, since, _)| *owner != steam_id || since.elapsed() > MARKET_SESSION_AGE);
    if session.is_none() {
        let price = market::get_item_price(&market_hash_name, None).await?;
        if price.currency == wanted {
            return Ok(price);
        }
        tracing::info!(
            steam_id,
            wanted,
            got = %price.currency,
            "market: prices here are in another currency, asking signed in"
        );
        let cookies = session::resolve(
            &app_handle,
            &agent_manager,
            &account,
            &steam_id,
            manual_cookies,
        )
        .await?;
        *session = Some((steam_id.clone(), Instant::now(), cookies));
    }
    let cookies = session.as_ref().map(|(_, _, cookies)| cookies.clone());
    drop(session);

    let signed_in = cookies.as_ref().map(|cookies| (steam_id.as_str(), cookies));
    let price = market::get_item_price(&market_hash_name, signed_in).await?;
    if price.currency != wanted {
        // Showing it anyway would mean listing in the wrong currency.
        return Err(AppError::MarketPriceFetchFailed(format!(
            "Steam answered in currency {}, not {wanted}",
            price.currency
        )));
    }
    Ok(price)
}

/// What the seller gets of a listing at `price`, or `None` if that can't be told yet.
#[cfg_attr(feature = "desktop", tauri::command)]
pub fn get_seller_amount(steam_id: String, price: f64) -> Option<f64> {
    market::seller_receives(&steam_id, price)
}

/// Lists `items` (`(assetid, price)` pairs, already adjusted/filtered by the caller - see
/// `market::list_items`'s doc comment) on the Steam Community market for `account`.
/// `manual_cookies` behaves exactly like [`get_inventory`]'s.
#[cfg_attr(feature = "desktop", tauri::command)]
#[allow(clippy::too_many_arguments)]
pub async fn list_items(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    manual_cookies: Option<SteamCookies>,
    items: Vec<(String, String)>,
    currency: Option<String>,
    delay: Option<f64>,
    dupes: Option<bool>,
) -> AppResult<ListItemsResult> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let cookies = session::resolve(
        &app_handle,
        &agent_manager,
        &account,
        &steam_id,
        manual_cookies,
    )
    .await?;
    let currency_code: u32 = currency.as_deref().unwrap_or("1").parse().unwrap_or(1);
    let wallet = market::fetch_wallet(&steam_id, &cookies).await;
    if let Some(code) = wallet.and_then(|wallet| wallet.currency) {
        currency::adopt(&app_handle, &steam_id, code).await?;
        if code != currency_code {
            tracing::warn!(
                steam_id,
                currency_code,
                wallet = code,
                "market: listed nothing, the prices aren't in the wallet's currency"
            );
            return Err(AppError::MarketCurrencyChanged);
        }
    }
    let result =
        market::list_items(&steam_id, &cookies, items, currency_code, wallet, delay).await?;
    let listed = result.successful as u64;
    let counts = Counts {
        items_listed: listed,
        dupes_listed: if dupes.unwrap_or_default() { listed } else { 0 },
        ..Default::default()
    };
    history::record(&app_handle, &steam_id, None, counts);
    Ok(result)
}

/// Annotates every cached item matching `market_hash_name` with a freshly-fetched `price_data` (an
/// item's stacked copies all share one `market_hash_name`, so more than one entry may update) and
/// persists the change - `main`'s `update_card_data`. Errors if `steam_id` has no cached inventory
/// at all, or no item in it matches `market_hash_name` (mirrors `main`'s same two failure cases,
/// typed instead of a raw string).
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn update_item_price_data(
    app_handle: AppHandle,
    steam_id: String,
    market_hash_name: String,
    price_data: PriceData,
) -> AppResult<Vec<InventoryItem>> {
    let currency = settings::get(&app_handle, &steam_id).await?.currency;
    let mut items = without_other_prices(cache::read(&app_handle, &steam_id)?, &currency);
    let mut updated = 0usize;
    for item in items.iter_mut() {
        if item.market_hash_name == market_hash_name {
            item.price_data = Some(price_data.clone());
            updated += 1;
        }
    }
    if updated == 0 {
        return Err(AppError::InventoryItemNotFound(market_hash_name));
    }
    cache::write(&app_handle, &steam_id, &items)?;
    Ok(items)
}

/// Cancels every active market listing for `account` - `main`'s `remove_market_listings`.
/// `manual_cookies` behaves exactly like [`get_inventory`]'s.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn remove_market_listings(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    manual_cookies: Option<SteamCookies>,
) -> AppResult<RemoveListingsResult> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let cookies = session::resolve(
        &app_handle,
        &agent_manager,
        &account,
        &steam_id,
        manual_cookies,
    )
    .await?;
    market::remove_market_listings(&steam_id, &cookies).await
}

/// This account's inventory selling preferences (`main`'s `tradingCards` settings category) -
/// price preference, price adjustment, sell-price limits, delay between listings. In agent mode the
/// currency is made to match the Steam Wallet first, so nothing is ever shown in another one.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_inventory_settings(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<InventorySettings> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let mut code = currency::known(&steam_id);
    if let (None, GamesAccount::Agent { username }) = (code, &account) {
        code = currency::ask_steam(&agent_manager, username, &steam_id).await;
    }
    if let Some(code) = code {
        currency::adopt(&app_handle, &steam_id, code).await?;
    }
    settings::get(&app_handle, &steam_id).await
}

/// Whole-struct replace - see `settings::set`'s doc comment for why this isn't a dot-path merge.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn set_inventory_settings(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    settings: InventorySettings,
) -> AppResult<InventorySettings> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    super::settings::set(&app_handle, &steam_id, settings).await
}

/// Every badge `account` can craft right now - see `badges::scan_craftable_badges`. Reports
/// progress through `badges::BADGE_SCAN_PROGRESS_EVENT`. `manual_cookies` behaves exactly like
/// [`get_inventory`]'s.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn scan_craftable_badges(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    manual_cookies: Option<SteamCookies>,
) -> AppResult<BadgeScanResult> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let cookies = session::resolve(
        &app_handle,
        &agent_manager,
        &account,
        &steam_id,
        manual_cookies,
    )
    .await?;
    badges::scan_craftable_badges(&app_handle, &steam_id, &cookies).await
}

/// Crafts each badge in `badges`, in order - see `badges::craft_badges`. One entry is the free
/// "Craft" button, several is the Gamer-tier "Craft all"; that gate lives in the frontend only.
/// Reports progress through `badges::BADGE_CRAFT_PROGRESS_EVENT`.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn craft_badges(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    manual_cookies: Option<SteamCookies>,
    badges: Vec<BadgeCraftRequest>,
) -> AppResult<BadgeCraftSummary> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let cookies = session::resolve(
        &app_handle,
        &agent_manager,
        &account,
        &steam_id,
        manual_cookies,
    )
    .await?;
    badges::craft_badges(&app_handle, &steam_id, &cookies, badges).await
}

/// Stops `account`'s running craft run before its next game (the game being crafted finishes).
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn cancel_badge_crafting(
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<()> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    badges::cancel_craft(&steam_id);
    Ok(())
}

/// Badges `account` keeps unticked in the "Craft all" review list.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_badge_craft_exclusions(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<Vec<BadgeKey>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    badge_exclusions::read(&app_handle, &steam_id).await
}

/// Remembers (or forgets) one badge as unticked in the "Craft all" review list.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn set_badge_craft_excluded(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    badge: BadgeKey,
    excluded: bool,
) -> AppResult<Vec<BadgeKey>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let list = badge_exclusions::set_excluded(&app_handle, &steam_id, badge, excluded).await?;
    tracing::info!(
        steam_id,
        app_id = badge.app_id,
        foil = badge.foil,
        excluded,
        "inventory: updated badge craft exclusion"
    );
    Ok(list)
}

/// What `account` can turn into gems, and the gems and sacks it has - see `gems::fetch`. `manual_cookies`
/// behaves exactly like [`get_inventory`]'s.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_gem_inventory(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    manual_cookies: Option<SteamCookies>,
) -> AppResult<GemInventory> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let cookies = session::resolve(
        &app_handle,
        &agent_manager,
        &account,
        &steam_id,
        manual_cookies,
    )
    .await?;
    gems::fetch(&steam_id, &cookies).await
}

/// How many gems each kind of item is worth - see `gems::values`. Needs no account.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_gem_values(
    app_handle: AppHandle,
    requests: Vec<ValueRequest>,
) -> AppResult<ValueLookup> {
    gems::values(&app_handle, requests).await
}

/// Turns each of `items` into gems, in order, which can't be undone - see `gems::turn_in`. Reports
/// progress through `gems::GEM_RUN_PROGRESS_EVENT`.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn turn_into_gems(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    manual_cookies: Option<SteamCookies>,
    items: Vec<TurnInRequest>,
) -> AppResult<Vec<TurnInResult>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let cookies = session::resolve(
        &app_handle,
        &agent_manager,
        &account,
        &steam_id,
        manual_cookies,
    )
    .await?;
    gems::turn_in(&app_handle, &steam_id, &cookies, items).await
}

/// Stops `account`'s running [`turn_into_gems`] after the item it's on.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn cancel_turn_into_gems(
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<()> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    gems::cancel(&steam_id);
    Ok(())
}

/// Packs gems into sacks, or opens sacks - see `gems::exchange`.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn exchange_gems(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    manual_cookies: Option<SteamCookies>,
    exchange: Exchange,
    sacks: u64,
) -> AppResult<()> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let cookies = session::resolve(
        &app_handle,
        &agent_manager,
        &account,
        &steam_id,
        manual_cookies,
    )
    .await?;
    gems::exchange(&steam_id, &cookies, exchange, sacks).await
}

/// The games `account` can make a booster pack for, and its gems - see `boosters::fetch_games`.
/// `manual_cookies` behaves exactly like [`get_inventory`]'s.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_booster_games(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    manual_cookies: Option<SteamCookies>,
) -> AppResult<BoosterGames> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let cookies = session::resolve(
        &app_handle,
        &agent_manager,
        &account,
        &steam_id,
        manual_cookies,
    )
    .await?;
    boosters::fetch_games(&steam_id, &cookies).await
}

/// The booster packs `account` owns.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_booster_packs(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    manual_cookies: Option<SteamCookies>,
) -> AppResult<Vec<BoosterPacks>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let cookies = session::resolve(
        &app_handle,
        &agent_manager,
        &account,
        &steam_id,
        manual_cookies,
    )
    .await?;
    boosters::fetch_packs(&steam_id, &cookies).await
}

/// Makes a booster pack for each of `packs` from gems, in order - see `boosters::make`. Reports progress
/// through `boosters::BOOSTER_RUN_PROGRESS_EVENT`.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn make_booster_packs(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    manual_cookies: Option<SteamCookies>,
    packs: Vec<MakeRequest>,
) -> AppResult<Vec<MakeResult>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let cookies = session::resolve(
        &app_handle,
        &agent_manager,
        &account,
        &steam_id,
        manual_cookies,
    )
    .await?;
    boosters::make(&app_handle, &steam_id, &cookies, packs, 0).await
}

/// Opens each of `packs`, in order, which can't be undone. Reports progress like [`make_booster_packs`].
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn open_booster_packs(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    manual_cookies: Option<SteamCookies>,
    packs: Vec<OpenRequest>,
) -> AppResult<Vec<OpenResult>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let cookies = session::resolve(
        &app_handle,
        &agent_manager,
        &account,
        &steam_id,
        manual_cookies,
    )
    .await?;
    boosters::open(&app_handle, &steam_id, &cookies, packs).await
}

/// Stops `account`'s running [`make_booster_packs`] or [`open_booster_packs`] after the pack it's on.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn cancel_booster_run(
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<()> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    boosters::cancel(&steam_id);
    Ok(())
}

/// The games `account` gets a booster pack for every day.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn get_booster_list(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<BoosterList> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    booster_list::read(&app_handle, &steam_id).await
}

#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn set_booster_list(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    list: BoosterList,
) -> AppResult<BoosterList> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    booster_list::save(&app_handle, &steam_id, list).await
}

/// Makes today's packs from the daily list, and returns how many - see `booster_list::run`. Meant to be
/// called regularly, and only for Gamer.
#[cfg_attr(feature = "desktop", tauri::command)]
pub async fn make_daily_booster_packs(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    manual_cookies: Option<SteamCookies>,
) -> AppResult<u32> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    if !booster_list::is_due(&app_handle, &steam_id).await? {
        return Ok(0);
    }
    let cookies = session::resolve(
        &app_handle,
        &agent_manager,
        &account,
        &steam_id,
        manual_cookies,
    )
    .await?;
    booster_list::run(&app_handle, &steam_id, &cookies).await
}
