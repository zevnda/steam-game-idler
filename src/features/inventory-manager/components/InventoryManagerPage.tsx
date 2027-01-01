import type {
  BadgeCraftRequest,
  BoosterGame,
  CraftableBadge,
  GemItem,
  InventoryItem,
  InventoryTab,
  PriceData,
  TurnInRequest,
} from '../types'
import type { GemCandidate } from './gems/GemReviewModal'
import type { FilterKey } from './InventoryFilterPanel'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBadgeCrafting } from '../hooks/useBadgeCrafting'
import { useBoosters } from '../hooks/useBoosters'
import { useGemList } from '../hooks/useGemList'
import { gemValueIdOf, useGems } from '../hooks/useGems'
import { useInventory } from '../hooks/useInventory'
import { useLockedItems } from '../hooks/useLockedItems'
import { formatCurrency, getCurrencyDecimalPlaces } from '../utils/currency'
import { errorMessageKey } from '../utils/errorMessageKey'
import { matchesSearch, matchesType } from '../utils/itemFilters'
import { CraftAllModal } from './badges/CraftAllModal'
import { CraftBadgeDialog } from './badges/CraftBadgeDialog'
import { InventoryBadgesTab } from './badges/InventoryBadgesTab'
import { InventoryBoostersTab } from './boosters/InventoryBoostersTab'
import { GemReviewModal } from './gems/GemReviewModal'
import { InventoryGemsTab } from './gems/InventoryGemsTab'
import { InventoryConnectPanel } from './InventoryConnectPanel'
import { InventoryEmptyBanner } from './InventoryEmptyBanner'
import {
  GEM_FILTERS,
  GEM_SORT_STYLES,
  InventoryFilterPanel,
  ITEM_FILTERS,
  SORT_STYLES,
} from './InventoryFilterPanel'
import { InventoryItemGrid } from './InventoryItemGrid'
import { InventoryPageHeader } from './InventoryPageHeader'
import { InventorySkeleton } from './InventorySkeleton'
import { PriceOrderModal } from './PriceOrderModal'
import {
  Alert,
  Button,
  cn,
  Tab,
  TabIndicator,
  TabList,
  TabListContainer,
  TabPanel,
  TabsRoot,
  toast,
} from '@heroui/react'
import { useRouter } from 'next/router'
import { PageBannerArea } from '@/shared/components/dashboard/PageBanner'
import { PageBody } from '@/shared/components/dashboard/PageBody'
import { CountChip } from '@/shared/components/dashboard/PageToolbar'
import { GameListTabPanel } from '@/shared/components/GameListTabPanel'
import { TierBadge } from '@/shared/components/TierBadge'
import { useAutoConnectSteamCookies } from '@/shared/hooks/useAutoConnectSteamCookies'
import { GemIcon, HammerIcon, PackIcon, RefreshIcon } from '@/shared/icons'
import { useProModalStore } from '@/shared/stores/proModalStore'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { useSettingsModalStore } from '@/shared/stores/settingsModalStore'
import { useSortPreferencesStore } from '@/shared/stores/sortPreferencesStore'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'
import { switchViewWithTransition } from '@/shared/utils/pageTransition'
import { hasGamerAccess } from '@/shared/utils/subscriptionAccess'

// Manual "fetch price" clicks only (see handleOpenPriceModal) - bulk flows (sellCandidates) call
// fetchItemPrice directly and are already spaced out server-side via settings.sellDelay, so this
// doesn't gate them. Mirrors `main`'s PriceData.tsx cooldown, which had the same scope.
const PRICE_FETCH_COOLDOWN_MS = 5_000

// Steam Community inventory/market management - trading cards, backgrounds, emoticons, boosters,
// and sale items (see src-tauri/src/inventory/mod.rs's doc comment for why this isn't card-
// specific). Replaces the inventory-manager.tsx placeholder, the last one.
//
// Page-scoped for its own items/settings (no DashboardShell sync hook/shared store) - see
// useInventory's own doc comment for why. The credentials check itself is NOT page-scoped though -
// `useAutoConnectSteamCookies` now reads a check `useSteamCookiesSync` already ran once in
// DashboardShell (see steamCookiesStore's doc comment), so it can skip InventoryConnectPanel
// entirely for a gamer-tier agent-mode account or one with previously-saved cookies (silent
// `connect`) without a fresh per-visit round trip; everyone else sees the panel once the check
// (and any trusted auto-connect it fires) has genuinely settled, then the full browse/manage view -
// mirrors CardFarmingStartPanel's identical gamer-tier automatic-vs-manual cookie split
// (the same template every cookie-gated feature follows), applied here to a one-shot fetch instead
// of a background farming cycle.
//
// Roughly how long turning in one item takes: the pause in gems.rs plus Steam's answer
const SECONDS_PER_GEM_ITEM = 1.5

// Four tabs: Items (everything above), Badges (crafting game badges from complete card sets - see
// useBadgeCrafting and src-tauri/src/inventory/badges.rs), Gems (turning items into gems - see useGems and
// gems.rs) and Booster packs (making and opening them - see useBoosters and boosters.rs). They share the
// one connected session and the toolbar; all but Items only ask Steam when they're first opened. The open tab resets to Items
// on every visit, since Items is what most people come here for.
export const InventoryManagerPage = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const account = useSessionStore(state => state.account)
  const openSettings = useSettingsModalStore(state => state.open)
  const isSettingsModalOpen = useSettingsModalStore(state => state.isOpen)
  const {
    items,
    settings,
    canAccessInventory,
    isInitializing,
    isFetching,
    isManualRefreshing,
    isListing,
    isRemovingListings,
    pricePendingIds,
    errorCode,
    connect,
    refresh,
    refreshSettings,
    fetchItemPrice,
    getSellerAmount,
    listItems,
    removeListings,
    reloadInventory,
    forgetItems,
    resolvedSteamId,
    getSessionArgs,
    toastActionError,
  } = useInventory()
  const badgeCrafting = useBadgeCrafting({
    getSessionArgs,
    toastActionError,
    resolvedSteamId,
    onInventoryChanged: reloadInventory,
  })
  const subscriptionTier = useSubscriptionStore(state => state.subscriptionTier)
  // Tabs that show something another tab changed, and load it again the next time they're opened
  const staleTabs = useRef(new Set<InventoryTab>())
  const markBoostersStale = useCallback(() => {
    staleTabs.current.add('boosters')
  }, [])
  const gems = useGems({
    getSessionArgs,
    toastActionError,
    resolvedSteamId,
    onTurnedIn: forgetItems,
    onGemsChanged: markBoostersStale,
  })
  const canCraftAll = hasGamerAccess(subscriptionTier)
  const openProModalWithTier = useProModalStore(state => state.openWithTier)
  const [activeTab, setActiveTab] = useState<InventoryTab>('items')
  const [craftTarget, setCraftTarget] = useState<CraftableBadge | null>(null)
  const [isCraftAllOpen, setIsCraftAllOpen] = useState(false)
  const [gemCandidates, setGemCandidates] = useState<GemCandidate[] | null>(null)
  const { isLocked, toggleLock } = useLockedItems()
  const gemList = useGemList(gems, isLocked)
  const boosters = useBoosters({
    getSessionArgs,
    toastActionError,
    resolvedSteamId,
    isLocked,
    onOpened: assetIds => {
      forgetItems(assetIds)
      staleTabs.current.add('items').add('gems')
    },
    onMade: () => staleTabs.current.add('items').add('gems'),
  })
  const [reviewedGames, setReviewedGames] = useState<BoosterGame[] | null>(null)
  const { isChecking, isAutoConnecting } = useAutoConnectSteamCookies(account, connect)
  const currency = settings?.currency ?? '1'
  const currencyDecimalPlaces = getCurrencyDecimalPlaces(currency)

  const [searchQuery, setSearchQuery] = useState('')
  // Persisted across navigation/reload/restart via `sortPreferencesStore` (localStorage) - see
  // GamesPage.tsx's identical wiring.
  const sortStyle = useSortPreferencesStore(state => state.inventory)
  const setSortPreference = useSortPreferencesStore(state => state.setSortPreference)
  const [filterValues, setFilterValues] = useState<Set<FilterKey>>(new Set())
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [priceDrafts, setPriceDrafts] = useState<Record<string, number>>({})
  const [priceModalAssetId, setPriceModalAssetId] = useState<string | null>(null)
  const [isSellingAll, setIsSellingAll] = useState(false)
  const [isSellingDupes, setIsSellingDupes] = useState(false)
  // Client-side rate-limit guard for the manual "fetch price" button - a plain ref (not state; a
  // cooldown tick shouldn't cause a re-render), read/written only inside handleOpenPriceModal.
  const priceFetchCooldownUntilRef = useRef(0)

  useEffect(() => {
    if (!account) {
      router.replace('/')
    }
  }, [account, router])

  // Prices that were typed or picked are amounts of the currency they were in
  const pricedIn = settings?.currency
  useEffect(() => {
    setPriceDrafts({})
    setSelectedIds(new Set())
  }, [pricedIn])

  // The Settings modal is an overlay (see useSettingsModalStore's doc comment), not a route change,
  // so this page never remounts while it's open - re-read this page's own settings copy on the
  // falling edge (modal just closed) so a price-adjustment/sell-limit/currency/sell-delay change
  // saved from the modal takes effect immediately instead of only after navigating away and back.
  const wasSettingsModalOpenRef = useRef(false)
  useEffect(() => {
    if (wasSettingsModalOpenRef.current && !isSettingsModalOpen) {
      refreshSettings()
    }
    wasSettingsModalOpenRef.current = isSettingsModalOpen
  }, [isSettingsModalOpen, refreshSettings])

  const filteredItems = useMemo(() => {
    let list = items

    if (searchQuery.trim()) {
      list = list.filter(item => matchesSearch(searchQuery, item.fullName, item.appName))
    }

    if (!filterValues.has('locked')) {
      list = list.filter(item => !isLocked(item.assetid))
    }

    if (filterValues.size === 0) return list

    const dupeCounts: Record<string, number> = {}
    if (filterValues.has('dupes')) {
      for (const item of list) {
        dupeCounts[item.marketHashName] = (dupeCounts[item.marketHashName] ?? 0) + 1
      }
    }

    return list.filter(item => {
      if (!matchesType(filterValues, item.itemType, item.foil)) return false
      if (filterValues.has('badge') && !(item.badgeLevel > 0)) return false
      if (filterValues.has('dupes') && !(dupeCounts[item.marketHashName] > 1)) return false
      if (filterValues.has('locked') && !isLocked(item.assetid)) return false
      // Just the items ticked for "List selected", to review them before listing. Live, so
      // unticking one here drops it from view straight away.
      if (filterValues.has('selected') && !selectedIds.has(item.assetid)) return false
      return true
    })
  }, [items, searchQuery, filterValues, isLocked, selectedIds])

  const sortedItems = useMemo(() => {
    const list = [...filteredItems]
    switch (sortStyle) {
      case 'name-asc':
        return list.sort((a, b) => a.fullName.localeCompare(b.fullName))
      case 'name-desc':
        return list.sort((a, b) => b.fullName.localeCompare(a.fullName))
      case 'game-asc':
        return list.sort((a, b) => a.appName.localeCompare(b.appName))
      case 'game-desc':
        return list.sort((a, b) => b.appName.localeCompare(a.appName))
      case 'badge-desc':
        return list.sort((a, b) => (b.badgeLevel || 0) - (a.badgeLevel || 0))
      default:
        return list
    }
  }, [filteredItems, sortStyle])

  // Duplicate detection ignores active filters/search (a distinct, global "clean up my inventory"
  // action, not scoped to whatever's currently being browsed) and locked items (locking an item is
  // this feature's one "never sell this automatically" affordance) - mirrors `main`'s
  // `handleSellAllDupes`, which also groups the full list rather than the filtered view.
  const dupeCandidates = useMemo(() => {
    const groups = new Map<string, InventoryItem[]>()
    for (const item of items) {
      if (isLocked(item.assetid)) continue
      const group = groups.get(item.marketHashName) ?? []
      group.push(item)
      groups.set(item.marketHashName, group)
    }
    const dupes: InventoryItem[] = []
    for (const group of groups.values()) {
      if (group.length > 1) dupes.push(...group.slice(1))
    }
    return dupes
  }, [items, isLocked])

  const selectedCount = useMemo(
    () => Array.from(selectedIds).filter(id => (priceDrafts[id] ?? 0) > 0).length,
    [selectedIds, priceDrafts],
  )

  const priceModalItem = priceModalAssetId
    ? (items.find(item => item.assetid === priceModalAssetId) ?? null)
    : null

  const toggleSelect = useCallback((assetid: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(assetid)) {
        next.delete(assetid)
      } else {
        next.add(assetid)
      }
      return next
    })
  }, [])

  const setPriceDraft = useCallback((assetid: string, value: number) => {
    setPriceDrafts(prev => ({ ...prev, [assetid]: value }))
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (value > 0) {
        next.add(assetid)
      } else {
        next.delete(assetid)
      }
      return next
    })
  }, [])

  // A cached price skips the cooldown entirely (just opens the modal on already-fetched data) -
  // mirrors `main`'s PriceData.tsx handleFetchPrice, including not opening the modal at all while
  // on cooldown (nothing to show yet, and opening-then-immediately-closing on the next real fetch
  // reads as a glitch).
  const handleOpenPriceModal = useCallback(
    (item: InventoryItem) => {
      if (item.priceData) {
        setPriceModalAssetId(item.assetid)
        return
      }
      const now = Date.now()
      if (now < priceFetchCooldownUntilRef.current) {
        const secondsLeft = Math.ceil((priceFetchCooldownUntilRef.current - now) / 1000)
        toast.warning(
          t('dashboard.inventoryManager.toasts.priceFetchCooldown', { seconds: secondsLeft }),
        )
        return
      }
      priceFetchCooldownUntilRef.current = now + PRICE_FETCH_COOLDOWN_MS
      setPriceModalAssetId(item.assetid)
      fetchItemPrice(item)
    },
    [fetchItemPrice, t],
  )

  const handlePickPrice = useCallback(
    (price: number) => {
      if (priceModalAssetId) setPriceDraft(priceModalAssetId, price)
    },
    [priceModalAssetId, setPriceDraft],
  )

  // Mirrors `main`'s handleSellSingleCard: a lock re-check (an item can be locked after being
  // priced/selected but before this fires) and priceAdjustment/sellLimit enforcement apply to every
  // listing path, not just the automatic sellCandidates flow - a manually entered price is still
  // adjusted and range-checked the same as an auto-filled one.
  const handleListSingle = useCallback(
    async (item: InventoryItem) => {
      const price = priceDrafts[item.assetid] ?? 0
      if (price <= 0) return
      if (isLocked(item.assetid)) {
        toast.warning(t('dashboard.inventoryManager.toasts.itemLocked'))
        return
      }
      const adjustedPrice = price + (settings?.priceAdjustment ?? 0)
      const sellLimit = settings?.sellLimit
      if (sellLimit && (adjustedPrice < sellLimit.min || adjustedPrice > sellLimit.max)) {
        toast.warning(
          t('dashboard.inventoryManager.toasts.priceOutOfRange', {
            price: adjustedPrice.toFixed(currencyDecimalPlaces),
            min: sellLimit.min.toFixed(currencyDecimalPlaces),
            max: sellLimit.max.toFixed(currencyDecimalPlaces),
          }),
        )
        return
      }
      await listItems([[item.assetid, adjustedPrice.toFixed(currencyDecimalPlaces)]])
      setPriceDrafts(prev => {
        const next = { ...prev }
        delete next[item.assetid]
        return next
      })
      setSelectedIds(prev => {
        const next = new Set(prev)
        next.delete(item.assetid)
        return next
      })
    },
    [priceDrafts, listItems, currencyDecimalPlaces, isLocked, settings, t],
  )

  const handleListSelected = useCallback(async () => {
    const priceAdjustment = settings?.priceAdjustment ?? 0
    const sellLimit = settings?.sellLimit
    const candidateIds = Array.from(selectedIds).filter(id => (priceDrafts[id] ?? 0) > 0)

    const unlockedIds = candidateIds.filter(id => !isLocked(id))
    const lockedCount = candidateIds.length - unlockedIds.length
    if (lockedCount > 0) {
      toast.warning(t('dashboard.inventoryManager.toasts.skippedLocked', { count: lockedCount }))
    }

    const pairs: [string, string][] = []
    let skippedOutOfRange = 0
    for (const id of unlockedIds) {
      const adjustedPrice = priceDrafts[id] + priceAdjustment
      if (sellLimit && (adjustedPrice < sellLimit.min || adjustedPrice > sellLimit.max)) {
        skippedOutOfRange++
        continue
      }
      pairs.push([id, adjustedPrice.toFixed(currencyDecimalPlaces)])
    }
    if (skippedOutOfRange > 0) {
      toast.warning(
        t('dashboard.inventoryManager.toasts.skippedOutOfRange', { count: skippedOutOfRange }),
      )
    }

    if (pairs.length === 0) {
      if (candidateIds.length > 0)
        toast.warning(t('dashboard.inventoryManager.toasts.noneEligible'))
      return
    }
    await listItems(pairs, settings?.sellDelay)
    setPriceDrafts({})
    setSelectedIds(new Set())
  }, [selectedIds, priceDrafts, listItems, settings, isLocked, currencyDecimalPlaces, t])

  // Shared by "List all" (candidates = the currently filtered view, matching `main`'s own scoping)
  // and "List dupes" (candidates = dupeCandidates, ignores filters). A user-entered `priceDrafts`
  // value (from the price modal or manual input, whichever is why the card shows as selected) wins
  // over the auto-computed price - it's an explicit override, not just a selection side-effect, so
  // it must be honored here the same as it already is by handleListSingle/handleListSelected. Only
  // items with no draft fall back to fetching a price and applying this account's price
  // preference/adjustment. Either way, anything outside the configured sell-limit range is skipped,
  // then everything that qualified is listed in one batched `list_items` call (the backend spaces
  // the actual listing requests out by `settings.sellDelay` itself - see inventory/market.rs - so
  // this doesn't need its own per-item client-side delay loop the way `main`'s sequential version
  // did).
  const sellCandidates = useCallback(
    async (candidates: InventoryItem[], dupes = false) => {
      if (!settings) return
      const pairs: [string, string][] = []
      const listedIds: string[] = []
      // Cache price per item name so duplicate copies reuse one fetch instead of one each.
      const priceCache = new Map<string, PriceData | undefined>()
      for (const item of candidates) {
        if (isLocked(item.assetid)) continue
        const customPrice = priceDrafts[item.assetid]
        if (customPrice > 0) {
          const finalPrice = customPrice + settings.priceAdjustment
          if (finalPrice < settings.sellLimit.min || finalPrice > settings.sellLimit.max) continue
          pairs.push([item.assetid, finalPrice.toFixed(currencyDecimalPlaces)])
          listedIds.push(item.assetid)
          continue
        }
        let priceData: PriceData | undefined
        if (priceCache.has(item.marketHashName)) {
          priceData = priceCache.get(item.marketHashName)
        } else {
          priceData = item.priceData
          if (!priceData) {
            try {
              priceData = (await fetchItemPrice(item, { silent: true })) ?? undefined
            } catch (error) {
              // Mirrors `main`'s sellCardsList: stop the whole batch the moment price-fetching hits
              // Steam's rate limit instead of hammering it again for every remaining candidate.
              if (String(error) === 'market_price_rate_limited') {
                toast.warning(t('dashboard.inventoryManager.errors.priceRateLimited'))
                break
              }
              priceCache.set(item.marketHashName, undefined)
              continue
            }
          }
          priceCache.set(item.marketHashName, priceData)
        }
        if (!priceData) continue
        const base =
          settings.pricePreference === 'lowestSellOrder'
            ? priceData.lowestSellOrder
            : (priceData.highestBuyOrder ?? priceData.lowestSellOrder)
        if (base === undefined) continue
        const finalPrice = base + settings.priceAdjustment
        if (finalPrice < settings.sellLimit.min || finalPrice > settings.sellLimit.max) continue
        pairs.push([item.assetid, finalPrice.toFixed(currencyDecimalPlaces)])
        listedIds.push(item.assetid)
      }
      if (pairs.length === 0) {
        toast.warning(t('dashboard.inventoryManager.toasts.noneEligible'))
        return
      }
      await listItems(pairs, settings.sellDelay, dupes)
      setPriceDrafts(prev => {
        const next = { ...prev }
        for (const id of listedIds) delete next[id]
        return next
      })
      setSelectedIds(prev => {
        const next = new Set(prev)
        for (const id of listedIds) next.delete(id)
        return next
      })
    },
    [settings, isLocked, priceDrafts, fetchItemPrice, listItems, t, currencyDecimalPlaces],
  )

  const handleSellAll = useCallback(async () => {
    setIsSellingAll(true)
    try {
      await sellCandidates(filteredItems)
    } finally {
      setIsSellingAll(false)
    }
  }, [filteredItems, sellCandidates])

  const handleSellDupes = useCallback(async () => {
    setIsSellingDupes(true)
    try {
      await sellCandidates(dupeCandidates, true)
    } finally {
      setIsSellingDupes(false)
    }
  }, [dupeCandidates, sellCandidates])

  // Single source of truth for "some bulk market action is in flight" - passed to both the header
  // (which also needs the individual flags below for each button's own spinner) and the item grid
  // (whose per-card "list single" button has no per-action flag of its own to check). See
  // InventoryPageHeader.tsx's doc comment on why this must gate every action, not just its own.
  // Crafting and gems count too: they use up items, so selling at the same time could list a card one
  // of them is about to need (or the other way round).
  const isBusy =
    isListing ||
    isSellingAll ||
    isSellingDupes ||
    isRemovingListings ||
    badgeCrafting.isCrafting ||
    gems.isRunning ||
    gems.isExchanging ||
    boosters.running !== null

  const isShowingConnectPanel =
    !(isInitializing || isChecking || isAutoConnecting || isManualRefreshing) && !canAccessInventory

  // The Badges tab scans when it's first opened (and again only on an explicit rescan) - see
  // useBadgeCrafting's doc comment.
  const { hasScanned, isScanning, scan, craft } = badgeCrafting
  useEffect(() => {
    if (activeTab === 'badges' && canAccessInventory && !hasScanned && !isScanning) {
      scan()
    }
  }, [activeTab, canAccessInventory, hasScanned, isScanning, scan])

  const { inventory: gemInventory, isLoading: isLoadingGems, load: loadGems } = gems
  const hasTriedGems = useRef(false)
  useEffect(() => {
    if (activeTab !== 'gems') hasTriedGems.current = false
    else if (canAccessInventory && !gemInventory && !isLoadingGems && !hasTriedGems.current) {
      // Only tries once by itself, so an error doesn't turn into a loop
      hasTriedGems.current = true
      loadGems()
    }
  }, [activeTab, canAccessInventory, gemInventory, isLoadingGems, loadGems])

  const { hasLoaded: hasBoosters, isLoading: isLoadingBoosters, load: loadBoosters } = boosters
  const hasTriedBoosters = useRef(false)
  useEffect(() => {
    if (activeTab !== 'boosters') hasTriedBoosters.current = false
    else if (
      canAccessInventory &&
      !hasBoosters &&
      !isLoadingBoosters &&
      !hasTriedBoosters.current
    ) {
      // Once, for the same reason
      hasTriedBoosters.current = true
      loadBoosters()
    }
  }, [activeTab, canAccessInventory, hasBoosters, isLoadingBoosters, loadBoosters])

  const { refreshGems } = boosters
  useEffect(() => {
    if (!canAccessInventory || !staleTabs.current.delete(activeTab)) return
    // A tab that hasn't been opened yet loads everything anyway
    if (activeTab === 'items') reloadInventory()
    else if (activeTab === 'gems' && gemInventory) loadGems(true)
    else if (activeTab === 'boosters' && hasBoosters) refreshGems()
    // Only when a tab is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab])

  const { values: gemValues } = gems
  // Never looked up for this, only shown when the Items tab already did
  const knownPrices = useMemo(
    () => new Map(items.map(item => [item.marketHashName, item.priceData?.lowestSellOrder])),
    [items],
  )
  const gemPriceOf = useCallback(
    (item: GemItem) => {
      const price = item.isMarketable && knownPrices.get(item.marketHashName)
      return price ? formatCurrency(price, currency) : null
    },
    [knownPrices, currency],
  )
  const toCandidate = (item: GemItem, limit?: number) => ({
    id: item.id,
    appId: item.valueKey.appId,
    name: item.name,
    appName: item.appName,
    image: item.image,
    gems: gemValues[gemValueIdOf(item)] ?? 0,
    assetIds: gemList.unlockedCopies(item).slice(0, limit),
  })

  // Selecting is the start of turning in several at once, which is part of Gamer
  const toggleGemItem = (item: GemItem) => {
    if (!canCraftAll) {
      openProModalWithTier('gamer')
      return
    }
    gemList.toggleSelect(item)
  }

  const handleTurnIntoGems = (requests: TurnInRequest[]) => {
    // Checked again here for the same reason as handleCraftAll
    if (requests.length > 1 && !hasGamerAccess(useSubscriptionStore.getState().subscriptionTier)) {
      openProModalWithTier('gamer')
      return
    }
    gemList.clearSelection()
    gems.turnIn(requests)
  }

  // Re-checks the tier when the list is submitted, not only when the button rendered, so a
  // downgrade while the list was open can't still run a multi-badge craft.
  const handleCraftAll = useCallback(
    (requests: BadgeCraftRequest[]) => {
      if (!hasGamerAccess(useSubscriptionStore.getState().subscriptionTier)) {
        openProModalWithTier('gamer')
        return
      }
      craft(requests)
    },
    [craft, openProModalWithTier],
  )

  if (!account) {
    return null
  }

  return (
    <div className='flex h-full flex-col'>
      <PageBody>
        {/* Its action buttons are gated on `canAccessInventory` (see useInventory.ts's doc comment
            for why raw `hasLoaded` alone isn't sufficient). Left out entirely while the credentials
            prompt shows, which has its own settings button, since nothing in it can be used yet. */}
        <TabsRoot
          className={cn(
            'tabs-transition-area flex flex-col',
            !isShowingConnectPanel && 'min-h-0 flex-1',
          )}
          isDisabled={!canAccessInventory}
          selectedKey={activeTab}
          onSelectionChange={key =>
            switchViewWithTransition('tabs', () => setActiveTab(key as InventoryTab))
          }
        >
          {/* Hidden, not unmounted, while the credentials prompt shows (nothing in it can be used yet,
            and the prompt has its own settings button) - the tab list has to stay registered. */}
          <div className={cn(isShowingConnectPanel && 'hidden')}>
            <InventoryPageHeader
              activeTab={activeTab}
              tabActions={
                activeTab === 'badges' ? (
                  <>
                    {/* A Gamer gate stays a real, pressable button styled to look disabled, opening the
                    upsell instead - see the "List dupes" button in InventoryPageHeader. */}
                    <Button
                      className={!canCraftAll ? 'opacity-50' : undefined}
                      isDisabled={
                        badgeCrafting.badges.length === 0 || isBusy || badgeCrafting.isScanning
                      }
                      isPending={badgeCrafting.isCrafting}
                      variant='secondary'
                      onPress={() =>
                        canCraftAll ? setIsCraftAllOpen(true) : openProModalWithTier('gamer')
                      }
                    >
                      <HammerIcon fontSize={16} />
                      {t('dashboard.inventoryManager.badges.craftAll')}
                      {!canCraftAll && <TierBadge tier='gamer' />}
                    </Button>
                    <Button
                      isIconOnly
                      aria-label={t('common.actions.refresh')}
                      isDisabled={isBusy}
                      isPending={badgeCrafting.isScanning}
                      variant='secondary'
                      onPress={scan}
                    >
                      <RefreshIcon fontSize={18} />
                    </Button>
                  </>
                ) : activeTab === 'boosters' ? (
                  <>
                    <Button
                      className={!canCraftAll ? 'opacity-50' : undefined}
                      isDisabled={boosters.selectableGames.length === 0 || isBusy}
                      variant='secondary'
                      onPress={() =>
                        canCraftAll ? boosters.toggleSelectAll() : openProModalWithTier('gamer')
                      }
                    >
                      {t('dashboard.achievements.selection.selectAll')}
                    </Button>
                    <Button
                      className={!canCraftAll ? 'opacity-50' : undefined}
                      isDisabled={(canCraftAll && boosters.selectedGames.length === 0) || isBusy}
                      onPress={() =>
                        canCraftAll
                          ? setReviewedGames(boosters.selectedGames)
                          : openProModalWithTier('gamer')
                      }
                    >
                      <PackIcon fontSize={16} />
                      {t('dashboard.inventoryManager.boosters.make')}
                      {boosters.selectedGames.length > 0 && (
                        <CountChip count={boosters.selectedGames.length} />
                      )}
                      {!canCraftAll && <TierBadge tier='gamer' />}
                    </Button>
                    <Button
                      isIconOnly
                      aria-label={t('common.actions.refresh')}
                      isDisabled={isBusy}
                      isPending={boosters.isLoading}
                      variant='secondary'
                      onPress={() => boosters.load()}
                    >
                      <RefreshIcon fontSize={18} />
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      className={!canCraftAll ? 'opacity-50' : undefined}
                      isDisabled={gemList.selectableItems.length === 0 || isBusy}
                      variant='secondary'
                      onPress={() =>
                        canCraftAll ? gemList.toggleSelectAll() : openProModalWithTier('gamer')
                      }
                    >
                      {t('dashboard.achievements.selection.selectAll')}
                    </Button>
                    <Button
                      className={!canCraftAll ? 'opacity-50' : undefined}
                      isDisabled={(canCraftAll && gemList.selectedItems.length === 0) || isBusy}
                      onPress={() =>
                        canCraftAll
                          ? setGemCandidates(gemList.selectedItems.map(item => toCandidate(item)))
                          : openProModalWithTier('gamer')
                      }
                    >
                      <GemIcon fontSize={16} />
                      {t('dashboard.inventoryManager.gems.turnIn')}
                      {gemList.selectedItems.length > 0 && (
                        <CountChip count={gemList.selectedItems.length} />
                      )}
                      {!canCraftAll && <TierBadge tier='gamer' />}
                    </Button>
                    <Button
                      isIconOnly
                      aria-label={t('common.actions.refresh')}
                      isDisabled={isBusy}
                      isPending={gems.isLoading}
                      variant='secondary'
                      onPress={() => gems.load()}
                    >
                      <RefreshIcon fontSize={18} />
                    </Button>
                  </>
                )
              }
              dupesCount={dupeCandidates.length}
              hasLoaded={canAccessInventory}
              isBusy={isBusy}
              isFetching={isFetching}
              isListing={isListing}
              isRemovingListings={isRemovingListings}
              isSellingAll={isSellingAll}
              isSellingDupes={isSellingDupes}
              itemCount={filteredItems.length}
              selectedCount={selectedCount}
              sellDelaySeconds={settings?.sellDelay ?? 10}
              onListSelected={handleListSelected}
              onOpenSettings={() => openSettings('inventoryManager')}
              onRefresh={refresh}
              onRemoveListings={removeListings}
              onSellAll={handleSellAll}
              onSellDupes={handleSellDupes}
              tabs={
                <TabListContainer className='shrink-0'>
                  <TabList aria-label={t('dashboard.sidebar.nav.inventoryManager')}>
                    <Tab className='gap-2 whitespace-nowrap' id='items'>
                      {t('dashboard.inventoryManager.tabs.items')}
                      {canAccessInventory && <CountChip count={filteredItems.length} />}
                      <TabIndicator />
                    </Tab>
                    <Tab className='gap-2 whitespace-nowrap' id='badges'>
                      {t('dashboard.inventoryManager.tabs.badges')}
                      {badgeCrafting.hasScanned && (
                        <CountChip count={badgeCrafting.badges.length} />
                      )}
                      <TabIndicator />
                    </Tab>
                    <Tab className='gap-2 whitespace-nowrap' id='gems'>
                      {t('dashboard.inventoryManager.tabs.gems')}
                      {gemInventory && <CountChip count={gemInventory.gems} />}
                      <TabIndicator />
                    </Tab>
                    <Tab className='gap-2 whitespace-nowrap' id='boosters'>
                      {t('dashboard.inventoryManager.filter.boosters')}
                      <TabIndicator />
                    </Tab>
                  </TabList>
                </TabListContainer>
              }
            />
          </div>

          {canAccessInventory && errorCode && (
            <div className='px-6 pt-4'>
              <Alert status='danger'>
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>{t('dashboard.inventoryManager.errors.title')}</Alert.Title>
                  <Alert.Description>
                    {t(errorMessageKey(errorCode), { code: errorCode })}
                  </Alert.Description>
                </Alert.Content>
              </Alert>
            </div>
          )}

          {isInitializing || isChecking || isAutoConnecting || isManualRefreshing ? (
            // Folds the shared credentials check (and any trusted auto-connect attempt it kicks off -
            // see useAutoConnectSteamCookies's doc comment) into the same skeleton branch as the
            // cache-read init - an account with already-valid cookies never flashes the connect panel
            // first. `isManualRefreshing` (not the broader `isFetching`, which also covers the first
            // connect above) replaces the grid with the skeleton again on an explicit refresh-button
            // click - real, visible feedback that the click did something, matching GamesPage's
            // identical `isManualRefreshing` pattern instead of refreshing silently in place.
            <InventorySkeleton />
          ) : !canAccessInventory ? null : (
            <>
              <TabPanel className='flex min-h-0 flex-1 flex-col p-0' id='items'>
                {items.length === 0 && !errorCode ? (
                  <PageBannerArea hasToolbar>
                    <InventoryEmptyBanner />
                  </PageBannerArea>
                ) : (
                  <div className='flex min-h-0 flex-1'>
                    <InventoryFilterPanel
                      filterKeys={ITEM_FILTERS}
                      filterValues={filterValues}
                      isDisabled={items.length === 0}
                      searchQuery={searchQuery}
                      sortStyle={sortStyle}
                      sortStyles={SORT_STYLES}
                      onFilterValuesChange={setFilterValues}
                      onSearchQueryChange={setSearchQuery}
                      onSortStyleChange={style => setSortPreference('inventory', style)}
                    />
                    {/* `overflow-hidden`, not `-auto` - InventoryItemGrid is virtualized (react-window's Grid
              owns its own scroll container), matching GamesPage's identical wrapper for GamesList. */}
                    <div className='min-h-0 flex-1 overflow-hidden'>
                      <InventoryItemGrid
                        currency={currency}
                        getSellerAmount={getSellerAmount}
                        isBusy={isBusy}
                        isFetchingPriceFor={marketHashName => pricePendingIds.has(marketHashName)}
                        isListing={isListing}
                        isLocked={isLocked}
                        isSelected={id => selectedIds.has(id)}
                        items={sortedItems}
                        priceValueFor={id => priceDrafts[id] ?? 0}
                        onListSingle={handleListSingle}
                        onOpenPriceModal={handleOpenPriceModal}
                        onPriceChange={setPriceDraft}
                        onToggleLock={toggleLock}
                        onToggleSelect={toggleSelect}
                      />
                    </div>
                  </div>
                )}
              </TabPanel>

              <GameListTabPanel id='badges'>
                <InventoryBadgesTab
                  badges={badgeCrafting.badges}
                  craftProgress={badgeCrafting.craftProgress}
                  failedAppIds={badgeCrafting.failedAppIds}
                  hasScanned={badgeCrafting.hasScanned}
                  isBusy={isBusy}
                  isCancelling={badgeCrafting.isCancelling}
                  isCrafting={badgeCrafting.isCrafting}
                  isScanning={badgeCrafting.isScanning}
                  lastRun={badgeCrafting.lastRun}
                  scanProgress={badgeCrafting.scanProgress}
                  onCancel={badgeCrafting.cancel}
                  onCraft={setCraftTarget}
                  onDismissLastRun={badgeCrafting.dismissLastRun}
                />
              </GameListTabPanel>

              <TabPanel className='flex min-h-0 flex-1 flex-col p-0' id='gems'>
                <InventoryGemsTab
                  availableOf={item => gemList.unlockedCopies(item).length}
                  filterPanel={
                    <InventoryFilterPanel
                      filterKeys={GEM_FILTERS}
                      filterValues={gemList.filterValues}
                      isDisabled={isBusy}
                      searchQuery={gemList.searchQuery}
                      sortStyle={gemList.sortStyle}
                      sortStyles={GEM_SORT_STYLES}
                      onFilterValuesChange={gemList.setFilterValues}
                      onSearchQueryChange={gemList.setSearchQuery}
                      onSortStyleChange={gemList.setSortStyle}
                    />
                  }
                  gems={gems}
                  isBusy={isBusy}
                  isFiltered={gemList.isFiltered}
                  items={gemList.items}
                  priceOf={gemPriceOf}
                  selectedIds={gemList.selectedIds}
                  onToggleSelect={toggleGemItem}
                  onTurnIn={item =>
                    setGemCandidates([toCandidate(item, canCraftAll ? undefined : 1)])
                  }
                />
              </TabPanel>

              <TabPanel className='flex min-h-0 flex-1 flex-col p-0' id='boosters'>
                <InventoryBoostersTab
                  boosters={boosters}
                  isBusy={isBusy}
                  reviewed={reviewedGames}
                  onReview={setReviewedGames}
                />
              </TabPanel>
            </>
          )}
        </TabsRoot>

        {/* Outside TabsRoot: its own Automatic/Manual tabs would be taken for this page's tabs, and be
            missing from the form. CardFarmingPage does the same. */}
        {isShowingConnectPanel && (
          <InventoryConnectPanel
            errorCode={errorCode}
            isConnecting={isFetching}
            onConnect={connect}
            onOpenSettings={() => openSettings('inventoryManager')}
          />
        )}

        <CraftBadgeDialog
          badge={craftTarget}
          onClose={() => setCraftTarget(null)}
          onConfirm={(badge, levels) => craft([{ appId: badge.appId, foil: badge.foil, levels }])}
        />

        <CraftAllModal
          badges={badgeCrafting.badges}
          exclusions={badgeCrafting.exclusions}
          isOpen={isCraftAllOpen}
          onConfirm={handleCraftAll}
          onExcludedChange={badgeCrafting.setExcluded}
          onOpenChange={setIsCraftAllOpen}
        />

        <GemReviewModal
          candidates={gemCandidates}
          secondsPerItem={SECONDS_PER_GEM_ITEM}
          title={t('dashboard.inventoryManager.gems.turnIn')}
          onClose={() => setGemCandidates(null)}
          onConfirm={handleTurnIntoGems}
        />

        <PriceOrderModal
          currency={currency}
          isLoading={priceModalItem ? pricePendingIds.has(priceModalItem.marketHashName) : false}
          item={priceModalItem}
          onOpenChange={open => !open && setPriceModalAssetId(null)}
          onPickPrice={handlePickPrice}
        />
      </PageBody>
    </div>
  )
}
