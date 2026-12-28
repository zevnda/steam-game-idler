import type { SignedInAccount } from '@/shared/stores/sessionStore'
import type { BoosterSortStyle, FilterKey } from '../components/InventoryFilterPanel'
import type {
  BoosterGame,
  BoosterGames,
  BoosterList,
  BoosterPacks,
  MakePackResult,
  OpenedCard,
  OpenPackResult,
  RunProgress,
  RunProgressEvent,
  SteamCookies,
} from '../types'
import { listen } from '@tauri-apps/api/event'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { matchesSearch } from '../utils/itemFilters'
import { toast } from '@heroui/react'
import { DAILY_PACKS_MADE_EVENT } from '@/shared/hooks/useDailyBoosterPacks'
import { useOwnedGameSort } from '@/shared/hooks/useOwnedGameSort'
import { useGamesListStore } from '@/shared/stores/gamesListStore'
import { useSortPreferencesStore } from '@/shared/stores/sortPreferencesStore'
import { invoke } from '@/shared/utils/invoke'
import { sortOwnedGames } from '@/shared/utils/sortOwnedGames'

// Event name from src-tauri/src/inventory/boosters.rs.
const BOOSTER_RUN_PROGRESS_EVENT = 'booster-run-progress'
const EMPTY_LIST: BoosterList = { games: [], keepGems: 0 }

interface UseBoostersOptions {
  // From useInventory - the same session/tier gate and error handling the Items tab uses.
  getSessionArgs: () => { account: SignedInAccount; manualCookies: SteamCookies | null } | null
  toastActionError: (error: unknown) => void
  resolvedSteamId: string | null
  isLocked: (assetId: string) => boolean
  // Opened packs have to leave the Items tab too
  onOpened: (assetIds: string[]) => void
  // Other tabs have to load again: there are new packs and fewer gems
  onMade: () => void
}

// The Boosters tab's data and actions: the games a pack can be made for, the packs the account owns, and
// the daily list. Loaded when the tab is first opened.
export const useBoosters = ({
  getSessionArgs,
  toastActionError,
  resolvedSteamId,
  isLocked,
  onOpened,
  onMade,
}: UseBoostersOptions) => {
  const { t, i18n } = useTranslation()
  const [data, setData] = useState<BoosterGames | null>(null)
  // `null` until they're known, since the whole inventory has to be read for them
  const [packs, setPacks] = useState<BoosterPacks[] | null>(null)
  const [list, setList] = useState<BoosterList>(EMPTY_LIST)
  const [isLoading, setIsLoading] = useState(false)
  const [running, setRunning] = useState<'making' | 'opening' | null>(null)
  const [progress, setProgress] = useState<RunProgress | null>(null)
  const [isCancelling, setIsCancelling] = useState(false)
  // Results of the last time packs were made, kept only while there's something in it that didn't work
  const [lastRun, setLastRun] = useState<MakePackResult[] | null>(null)
  const [openedCards, setOpenedCards] = useState<(OpenedCard & { id: string })[]>([])
  // Steam can keep listing a pack for a moment after it's gone
  const goneRef = useRef(new Set<string>())
  const steamIdRef = useRef(resolvedSteamId)
  steamIdRef.current = resolvedSteamId

  const savedSortStyle = useSortPreferencesStore(state => state.boosters)
  const setSortPreference = useSortPreferencesStore(state => state.setSortPreference)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterValues, setFilterValues] = useState<Set<FilterKey>>(new Set())
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())

  const isByPrice = savedSortStyle === 'gems-asc'
  const { options, effectiveStyle } = useOwnedGameSort(isByPrice ? 'titleAsc' : savedSortStyle)
  const sortStyle = isByPrice ? savedSortStyle : effectiveStyle
  const ownedGames = useGamesListStore(state => state.ownedGames)
  const hiddenGames = useGamesListStore(state => state.hiddenGames)
  const hiddenIds = useMemo(() => new Set(hiddenGames.map(({ appId }) => appId)), [hiddenGames])

  const loadPacks = useCallback(async () => {
    const session = getSessionArgs()
    if (!session) return
    try {
      const loaded = await invoke<BoosterPacks[]>('get_booster_packs', { ...session })
      setPacks(
        loaded
          .map(pack => ({
            ...pack,
            assetIds: pack.assetIds.filter(id => !goneRef.current.has(id)),
          }))
          .filter(pack => pack.assetIds.length > 0),
      )
    } catch (error) {
      console.error('Error in (get_booster_packs):', error)
      toastActionError(error)
    }
  }, [getSessionArgs, toastActionError])

  // `isQuiet` keeps what's on screen while it loads
  const loadGames = useCallback(
    async (isQuiet = false) => {
      const session = getSessionArgs()
      if (!session) return
      if (!isQuiet) setIsLoading(true)
      try {
        const [games, saved] = await Promise.all([
          invoke<BoosterGames>('get_booster_games', { ...session }),
          invoke<BoosterList>('get_booster_list', { account: session.account }),
        ])
        setData(games)
        setList(saved)
      } catch (error) {
        console.error('Error in (get_booster_games):', error)
        if (!isQuiet) toastActionError(error)
      } finally {
        setIsLoading(false)
      }
    },
    [getSessionArgs, toastActionError],
  )

  const load = useCallback(async () => {
    await Promise.all([loadGames(), loadPacks()])
  }, [loadGames, loadPacks])

  const hasData = data !== null
  useEffect(() => {
    const unlisten = listen<RunProgressEvent>(BOOSTER_RUN_PROGRESS_EVENT, ({ payload }) => {
      if (steamIdRef.current && payload.steamId !== steamIdRef.current) return
      setProgress({ done: payload.done, total: payload.total })
    })
    return () => {
      unlisten.then(fn => fn())
    }
  }, [])
  useEffect(() => {
    if (!hasData) return
    const refresh = () => {
      loadGames(true)
      loadPacks()
    }
    window.addEventListener(DAILY_PACKS_MADE_EVENT, refresh)
    return () => window.removeEventListener(DAILY_PACKS_MADE_EVENT, refresh)
  }, [hasData, loadGames, loadPacks])

  const make = async (requests: { appId: number; price: number }[]) => {
    const session = getSessionArgs()
    if (!session || requests.length === 0) return
    setRunning('making')
    setIsCancelling(false)
    setProgress({ done: 0, total: requests.length })
    setLastRun(null)
    setSelectedIds(new Set())
    try {
      const results = await invoke<MakePackResult[]>('make_booster_packs', {
        ...session,
        packs: requests,
      })
      const made = results.filter(({ outcome }) => outcome.status === 'done').length
      if (made > 0) {
        toast.success(t('dashboard.inventoryManager.boosters.made', { count: made }))
        onMade()
      }
      if (made < results.length) setLastRun(results)
      await loadGames(true)
      void loadPacks()
    } catch (error) {
      console.error('Error in (make_booster_packs):', error)
      toastActionError(error)
    } finally {
      setRunning(null)
      setProgress(null)
    }
  }

  const open = async (requests: { appId: number; assetId: string }[]) => {
    const session = getSessionArgs()
    if (!session || requests.length === 0) return
    setRunning('opening')
    setIsCancelling(false)
    setProgress({ done: 0, total: requests.length })
    setOpenedCards([])
    try {
      const results = await invoke<OpenPackResult[]>('open_booster_packs', {
        ...session,
        packs: requests,
      })
      const cards: (OpenedCard & { id: string })[] = []
      const gone: string[] = []
      for (const { assetId, outcome } of results) {
        if (outcome.status !== 'done') continue
        // The same card can be in there twice
        cards.push(...outcome.cards.map((card, index) => ({ ...card, id: `${assetId}-${index}` })))
        gone.push(assetId)
        goneRef.current.add(assetId)
      }
      setOpenedCards(cards)
      setPacks(
        previous =>
          previous
            ?.map(pack => ({
              ...pack,
              assetIds: pack.assetIds.filter(id => !goneRef.current.has(id)),
            }))
            .filter(pack => pack.assetIds.length > 0) ?? null,
      )
      onOpened(gone)
      if (results.some(({ outcome }) => outcome.status === 'rateLimited')) {
        toast.warning(t('dashboard.inventoryManager.badges.results.rateLimited'))
      } else if (results.some(({ outcome }) => outcome.status === 'failed')) {
        toast.danger(t('common.errors.generic'))
      }
    } catch (error) {
      console.error('Error in (open_booster_packs):', error)
      toastActionError(error)
    } finally {
      setRunning(null)
      setProgress(null)
    }
  }

  const cancel = async () => {
    const session = getSessionArgs()
    if (!session) return
    setIsCancelling(true)
    try {
      await invoke('cancel_booster_run', { account: session.account })
    } catch (error) {
      console.error('Error in (cancel_booster_run):', error)
      setIsCancelling(false)
    }
  }

  const saveList = async (next: BoosterList) => {
    const session = getSessionArgs()
    if (!session) return
    const previous = list
    setList(next)
    try {
      await invoke('set_booster_list', { account: session.account, list: next })
    } catch (error) {
      console.error('Error in (set_booster_list):', error)
      setList(previous)
      toastActionError(error)
    }
  }

  const dailyIds = useMemo(() => new Set(list.games.map(({ appId }) => appId)), [list])
  const toggleDaily = ({ appId, name }: BoosterGame) =>
    saveList({
      ...list,
      games: dailyIds.has(appId)
        ? list.games.filter(game => game.appId !== appId)
        : [...list.games, { appId, name }],
    })

  const visibleGames = useMemo(
    () => (data?.games ?? []).filter(({ appId }) => !hiddenIds.has(appId)),
    [data, hiddenIds],
  )

  const sortedGames = useMemo(() => {
    const { compare } = new Intl.Collator(i18n.language)
    const byName = (a: BoosterGame, b: BoosterGame) => compare(a.name, b.name)
    // Playtime and the like come from the library, so its games are sorted and their places used. One
    // that isn't in there goes last.
    const places =
      sortStyle === 'gems-asc' || sortStyle === 'titleAsc' || sortStyle === 'titleDesc'
        ? null
        : new Map(
            sortOwnedGames(ownedGames, sortStyle, i18n.language).map(({ appId }, index) => [
              appId,
              index,
            ]),
          )
    const placeOf = ({ appId }: BoosterGame) => places?.get(appId) ?? ownedGames.length
    return [...visibleGames].sort((a, b) => {
      // The ones that can't be made today go last
      if (a.isAvailable !== b.isAvailable) return a.isAvailable ? -1 : 1
      if (places) return placeOf(a) - placeOf(b) || byName(a, b)
      if (sortStyle === 'gems-asc') return a.price - b.price || byName(a, b)
      return sortStyle === 'titleDesc' ? byName(b, a) : byName(a, b)
    })
  }, [visibleGames, ownedGames, sortStyle, i18n.language])

  const games = useMemo(
    () =>
      sortedGames.filter(
        game =>
          matchesSearch(searchQuery, game.name, '') &&
          (!filterValues.has('daily') || dailyIds.has(game.appId)) &&
          (!filterValues.has('selected') || selectedIds.has(game.appId)),
      ),
    [sortedGames, searchQuery, filterValues, dailyIds, selectedIds],
  )

  const selectableGames = games.filter(game => game.isAvailable)
  const selectedGames = visibleGames.filter(game => game.isAvailable && selectedIds.has(game.appId))

  const toggleSelect = ({ appId }: BoosterGame) =>
    setSelectedIds(previous => {
      const next = new Set(previous)
      if (!next.delete(appId)) next.add(appId)
      return next
    })

  // Only what's showing, like the Gems tab's
  const toggleSelectAll = () => {
    const isEverySelected = selectableGames.every(({ appId }) => selectedIds.has(appId))
    setSelectedIds(previous => {
      const next = new Set(previous)
      for (const { appId } of selectableGames) {
        if (isEverySelected) next.delete(appId)
        else next.add(appId)
      }
      return next
    })
  }

  const openablePacks = useMemo(
    () =>
      packs
        ?.map(pack => ({ ...pack, assetIds: pack.assetIds.filter(id => !isLocked(id)) }))
        .filter(pack => pack.assetIds.length > 0) ?? null,
    [packs, isLocked],
  )

  return {
    hasLoaded: hasData,
    hasGames: visibleGames.length > 0,
    gems: data?.gems ?? 0,
    prices: useMemo(() => new Map(data?.games.map(game => [game.appId, game.price])), [data]),
    games,
    isFiltered: searchQuery.trim() !== '' || filterValues.size > 0,
    packs: openablePacks,
    list,
    dailyIds,
    isLoading,
    running,
    progress,
    isCancelling,
    lastRun,
    openedCards,
    selectedIds,
    selectedGames,
    selectableGames,
    searchQuery,
    setSearchQuery,
    filterValues,
    setFilterValues,
    sortStyle,
    sortStyles: [...options, 'gems-asc' as const],
    setSortStyle: (style: BoosterSortStyle) => setSortPreference('boosters', style),
    load,
    refreshGems: () => loadGames(true),
    make,
    open,
    cancel,
    saveList,
    toggleDaily,
    toggleSelect,
    toggleSelectAll,
    dismissLastRun: () => setLastRun(null),
    clearOpenedCards: () => setOpenedCards([]),
  }
}
