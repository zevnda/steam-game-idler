// Mirrors src-tauri/src/inventory/mod.rs (serde `rename_all = "camelCase"`). Despite `main`'s
// "trading cards" framing, this covers every marketable Steam Community item type sharing the
// `item_class_N` tag family (trading cards, backgrounds, emoticons, boosters, sale items) - see
// that Rust module's doc comment. Naming throughout this feature says "inventory"/"item", not
// "card", for the same reason.
export interface InventoryItem {
  id: string
  assetid: string
  appId: number
  image: string
  href: string
  appName: string
  fullName: string
  marketHashName: string
  badgeLevel: number
  itemType: string
  foil: boolean
  priceData?: PriceData
}

// `[price, quantity, formatted label]` - mirrors Rust's `OrderGraphEntry` tuple exactly.
export type OrderGraphEntry = [number, number, string]

export interface PriceData {
  sellOrderGraph: OrderGraphEntry[]
  buyOrderGraph: OrderGraphEntry[]
  highestBuyOrder?: number
  lowestSellOrder?: number
  buyOrderSummary: string
  sellOrderSummary: string
  /** Steam currency ID, like `InventorySettings.currency`. */
  currency: string
}

export interface ListingResult {
  assetid: string
  success: boolean
  message?: string
  needsEmailConfirmation: boolean
  needsMobileConfirmation: boolean
}

export interface ListItemsResult {
  results: ListingResult[]
  total: number
  successful: number
}

export interface RemovedListing {
  listingId: string
  assetId: string
  success: boolean
}

export interface RemoveListingsResult {
  totalListings: number
  processedListings: number
  results: RemovedListing[]
  successfulRemovals: number
}

// Mirrors src-tauri/src/inventory/settings.rs. Renamed/typed vs. `main`'s `tradingCards` settings
// category the same way the Rust struct was - these preferences govern selling whatever gets
// listed through this feature, not trading cards specifically.
export type PricePreference = 'highestBuyOrder' | 'lowestSellOrder'

export interface SellLimit {
  min: number
  max: number
}

export interface InventorySettings {
  pricePreference: PricePreference
  priceAdjustment: number
  sellLimit: SellLimit
  sellDelay: number
  /** Steam currency ID, e.g. "1" = USD - see `../utils/currency.ts`'s `STEAM_CURRENCY_ISO`. */
  currency: string
  /** It's the Steam Wallet's, so there's nothing to choose - see src-tauri/src/inventory/currency.rs. */
  currencyFromWallet: boolean
}

// Mirrors src-tauri/src/steam_community/mod.rs::SteamCookies. Each cookie-authenticated feature
// keeps its own copy of this shape (card-farming has one too) rather than a shared frontend type -
// see that feature's own types.ts for the precedent this follows.
export interface SteamCookies {
  sid: string
  sls: string
  sma?: string
}

// Mirrors src-tauri/src/inventory/badges.rs (badge crafting).
export interface BadgeCard {
  name: string
  image: string
  // Copies of this card in the inventory - 0 if not owned.
  quantity: number
}

export interface CraftableBadge {
  appId: number
  appName: string
  foil: boolean
  currentLevel: number
  maxLevel: number
  // Already capped at `maxLevel - currentLevel`.
  craftableLevels: number
  cards: BadgeCard[]
}

export interface BadgeScanResult {
  badges: CraftableBadge[]
  // Games Steam marked craftable whose details couldn't be read - left out of `badges`.
  failedAppIds: number[]
}

// Mirrors src-tauri/src/inventory/badge_exclusions.rs::BadgeKey - a game's regular and foil badges
// are separate entries.
export interface BadgeKey {
  appId: number
  foil: boolean
}

export interface BadgeCraftRequest extends BadgeKey {
  levels: number
}

export type BadgeCraftSkipReason = 'nothingToCraft' | 'rateLimited' | 'cancelled'

export type BadgeCraftOutcome =
  | { status: 'crafted'; levels: number; newLevel: number }
  | { status: 'skipped'; reason: BadgeCraftSkipReason }
  | { status: 'failed'; message: string }

export interface BadgeCraftResult extends BadgeKey {
  outcome: BadgeCraftOutcome
}

export interface BadgeCraftSummary {
  results: BadgeCraftResult[]
}

export interface RunProgress {
  done: number
  total: number
}

// Payload of the backend's `badge-scan-progress`, `badge-craft-progress` and `gem-run-progress` events.
export interface RunProgressEvent extends RunProgress {
  steamId: string
}

// Mirrors src-tauri/src/inventory/gems.rs.
export interface GemItem {
  id: string
  name: string
  appName: string
  image: string
  marketHashName: string
  itemType: string
  isMarketable: boolean
  valueKey: { appId: number; itemType: number; foil: boolean }
  // Identical copies
  assetIds: string[]
}

export interface GemInventory {
  items: GemItem[]
  gems: number
  sacks: number
  // Can be less than `gems / 1000`, see the backend
  packableSacks: number
}

export interface GemValueLookup {
  values: (number | null)[]
  isRateLimited: boolean
}

export interface TurnInRequest {
  assetId: string
  appId: number
  gems: number
}

export interface TurnInResult {
  assetId: string
  outcome: RunOutcome<{ gems: number }>
}

export type GemExchange = 'pack' | 'unpack'

export interface BoosterGame {
  appId: number
  name: string
  // In gems
  price: number
  // `false` once today's pack is made
  isAvailable: boolean
  availableAtMs: number | null
}

export interface BoosterGames {
  games: BoosterGame[]
  gems: number
}

export interface BoosterPacks {
  id: string
  appId: number
  name: string
  isMarketable: boolean
  assetIds: string[]
}

// How one thing in a run ended, with `Done` for one that worked
type RunOutcome<Done> =
  | ({ status: 'done' } & Done)
  | { status: 'failed'; message: string }
  | { status: 'rateLimited' }
  | { status: 'cancelled' }

export interface MakePackResult {
  appId: number
  outcome: RunOutcome<{ gems: number }>
}

export interface OpenedCard {
  name: string
  image: string
  foil: boolean
}

export interface OpenPackResult {
  assetId: string
  outcome: RunOutcome<{ cards: OpenedCard[] }>
}

// The games to make a pack for every day
export interface BoosterList {
  games: { appId: number; name: string }[]
  keepGems: number
}

export type InventoryTab = 'items' | 'badges' | 'gems' | 'boosters'
