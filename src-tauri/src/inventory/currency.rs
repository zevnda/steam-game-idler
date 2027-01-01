//! Which currency an account's prices are in. That's always its Steam Wallet's: Steam reads the
//! number it's sent as an amount in that currency, whatever the app believes. With the setting on
//! USD and a wallet in INR, a $5.00 item went up for 5 rupees.
//!
//! So the setting follows the wallet, as soon as it's known:
//! - Agent mode asks Steam over the live connection, which needs no cookies.
//! - Otherwise it's on the inventory page ([`super::market::fetch_wallet`]), once there are cookies.
//!
//! If neither works, the setting stays what it was and the user can change it.

use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

use crate::host::{AppHandle, Emitter};
use base64::prelude::{Engine as _, BASE64_STANDARD as BASE64};
use serde::Serialize;

use crate::error::AppResult;
use crate::plugins::messages::Layout;
use crate::steam_agent::ipc::RawSteamRequest;
use crate::steam_agent::AgentManager;

use super::settings::{self, InventorySettings, SellLimit};

const CURRENCY_CHANGED_EVENT: &str = "inventory-currency-changed";
const WALLET_METHOD: &str = "UserAccount.GetClientWalletDetails#1";
/// Settings are read before anything is shown, so a slow answer can't hold that up for long.
const PATIENCE: Duration = Duration::from_secs(5);
/// A wallet's currency only changes when its owner moves to another country.
const ASK_AGAIN_AFTER: Duration = Duration::from_secs(60 * 60);

/// Each currency Steam has wallets in, with what one US dollar is worth in it. Only roughly, rounded
/// to an easy number: it's for the default price limits, which mean nothing if 10 is 10 cents.
/// Has to have the same ids as `STEAM_CURRENCY_ISO` in the frontend's `utils/currency.ts`.
const CURRENCIES: [(u32, f64); 37] = [
    (1, 1.0),      // USD
    (2, 1.0),      // GBP
    (3, 1.0),      // EUR
    (4, 1.0),      // CHF
    (5, 100.0),    // RUB
    (6, 5.0),      // PLN
    (7, 5.0),      // BRL
    (8, 100.0),    // JPY
    (9, 10.0),     // NOK
    (10, 20000.0), // IDR
    (11, 5.0),     // MYR
    (12, 50.0),    // PHP
    (13, 1.0),     // SGD
    (14, 50.0),    // THB
    (15, 20000.0), // VND
    (16, 1000.0),  // KRW
    (18, 50.0),    // UAH
    (19, 20.0),    // MXN
    (20, 1.0),     // CAD
    (21, 1.0),     // AUD
    (22, 1.0),     // NZD
    (23, 10.0),    // CNY
    (24, 100.0),   // INR
    (25, 1000.0),  // CLP
    (26, 5.0),     // PEN
    (27, 5000.0),  // COP
    (28, 20.0),    // ZAR
    (29, 10.0),    // HKD
    (30, 50.0),    // TWD
    (31, 5.0),     // SAR
    (32, 5.0),     // AED
    (35, 5.0),     // ILS
    (37, 500.0),   // KZT
    (38, 1.0),     // KWD
    (39, 5.0),     // QAR
    (40, 500.0),   // CRC
    (41, 50.0),    // UYU
];

fn dollar_in(code: u32) -> Option<f64> {
    CURRENCIES
        .iter()
        .find(|(known, _)| *known == code)
        .map(|(_, worth)| *worth)
}

/// Wallets already asked about since the app started, by SteamID64.
static KNOWN: LazyLock<Mutex<HashMap<String, (Instant, u32)>>> = LazyLock::new(Default::default);

pub fn known(steam_id: &str) -> Option<u32> {
    let known = KNOWN.lock().unwrap_or_else(|e| e.into_inner());
    known
        .get(steam_id)
        .filter(|(asked, _)| asked.elapsed() < ASK_AGAIN_AFTER)
        .map(|(_, code)| *code)
}

/// Asks Steam for the wallet's currency over an agent session. `None` if it can't be told.
pub async fn ask_steam(
    agent_manager: &AgentManager,
    username: &str,
    steam_id: &str,
) -> Option<u32> {
    let request = RawSteamRequest {
        method: Some(WALLET_METHOD.to_string()),
        payload_b64: Some(String::new()),
        timeout_ms: Some(PATIENCE.as_millis() as u32),
        ..Default::default()
    };
    let asking = agent_manager.raw_steam(username, "steam_call", None, None, request, PATIENCE);
    let reply = match tokio::time::timeout(PATIENCE, asking).await {
        Ok(Ok(reply)) => reply,
        Ok(Err(e)) => {
            tracing::warn!(steam_id, error = %e, "inventory: couldn't ask for the wallet's currency");
            return None;
        }
        Err(_) => {
            tracing::warn!(
                steam_id,
                "inventory: Steam took too long to give the wallet's currency"
            );
            return None;
        }
    };
    let bytes = BASE64.decode(reply["payloadB64"].as_str()?).ok()?;
    let wallet = Layout::of_reply(WALLET_METHOD)?
        .decode(&bytes, &Default::default())
        .ok()?;
    u32::try_from(wallet["currency_code"].as_u64()?).ok()
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct CurrencyChanged<'a> {
    steam_id: &'a str,
    currency: &'a str,
}

/// `settings` with the wallet's currency, or `None` if that changes nothing.
fn follow_wallet(settings: &InventorySettings, code: u32) -> Option<InventorySettings> {
    let worth = dollar_in(code)?;
    let currency = code.to_string();
    if settings.currency == currency {
        return (!settings.currency_from_wallet).then(|| InventorySettings {
            currency_from_wallet: true,
            ..settings.clone()
        });
    }
    let before = settings.currency.parse().ok().and_then(dollar_in);
    let mut next = InventorySettings {
        currency,
        currency_from_wallet: true,
        ..settings.clone()
    };
    // These are amounts of the old currency. Between two that are worth about the same they still
    // do what the user meant, and otherwise they'd skip everything or protect nothing.
    if before != Some(worth) {
        let defaults = InventorySettings::default();
        next.price_adjustment = defaults.price_adjustment;
        next.sell_limit = SellLimit {
            min: defaults.sell_limit.min * worth,
            max: defaults.sell_limit.max * worth,
        };
    }
    Some(next)
}

/// Remembers the wallet's currency and makes the settings match it. Tells the frontend if that
/// changed the currency, since the prices it shows are then in the old one.
pub async fn adopt(app_handle: &AppHandle, steam_id: &str, code: u32) -> AppResult<()> {
    if dollar_in(code).is_none() {
        tracing::warn!(
            steam_id,
            code,
            "inventory: the wallet has a currency SGI doesn't know"
        );
        return Ok(());
    }
    KNOWN
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .insert(steam_id.to_string(), (Instant::now(), code));

    let Some((before, after)) =
        settings::update(app_handle, steam_id, |now| follow_wallet(now, code)).await?
    else {
        return Ok(());
    };
    if before.currency != after.currency {
        tracing::info!(
            steam_id,
            from = %before.currency,
            to = %after.currency,
            "inventory: changed the currency to the Steam Wallet's"
        );
        let changed = CurrencyChanged {
            steam_id,
            currency: &after.currency,
        };
        let _ = app_handle.emit(CURRENCY_CHANGED_EVENT, changed);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn custom(currency: &str) -> InventorySettings {
        InventorySettings {
            currency: currency.to_string(),
            price_adjustment: -0.05,
            sell_limit: SellLimit { min: 0.1, max: 3.0 },
            ..Default::default()
        }
    }

    #[test]
    fn a_wallet_worth_much_less_resets_the_amounts() {
        let inr = follow_wallet(&custom("1"), 24).expect("changes");
        assert_eq!(inr.currency, "24");
        assert!(inr.currency_from_wallet);
        assert_eq!(inr.price_adjustment, 0.0);
        assert_eq!((inr.sell_limit.min, inr.sell_limit.max), (1.0, 1000.0));
    }

    #[test]
    fn a_wallet_worth_about_the_same_keeps_them() {
        let eur = follow_wallet(&custom("1"), 3).expect("changes");
        assert_eq!(eur.currency, "3");
        assert_eq!(eur.price_adjustment, -0.05);
        assert_eq!((eur.sell_limit.min, eur.sell_limit.max), (0.1, 3.0));
    }

    #[test]
    fn the_right_currency_only_gets_marked() {
        let marked = follow_wallet(&custom("24"), 24).expect("marks it");
        assert_eq!(marked.sell_limit.max, 3.0);
        assert!(follow_wallet(&marked, 24).is_none());
    }

    #[test]
    fn an_unknown_currency_changes_nothing() {
        assert!(follow_wallet(&custom("1"), 0).is_none());
        assert!(follow_wallet(&custom("1"), 17).is_none());
    }

    #[test]
    fn sgi_can_read_what_steam_answers() {
        let layout = Layout::of_reply(WALLET_METHOD).expect("known method");
        let sent = serde_json::json!({ "has_wallet": true, "currency_code": 24 });
        let bytes = layout.encode(&sent, &Default::default()).expect("encodes");
        let read = layout.decode(&bytes, &Default::default()).expect("decodes");
        assert_eq!(read["currency_code"], 24);
    }

    /// The frontend needs a name for each of them.
    #[test]
    fn the_frontend_has_the_same_currencies() {
        let source = include_str!("../../../src/features/inventory-manager/utils/currency.ts");
        let list = source.split("STEAM_CURRENCY_ISO").nth(1).expect("the list");
        let list = &list[..list.find('}').expect("its end")];
        let ids: Vec<u32> = list
            .lines()
            .filter_map(|line| {
                line.trim()
                    .strip_prefix('\'')?
                    .split('\'')
                    .next()?
                    .parse()
                    .ok()
            })
            .collect();
        assert_eq!(ids, CURRENCIES.map(|(code, _)| code));
    }
}
