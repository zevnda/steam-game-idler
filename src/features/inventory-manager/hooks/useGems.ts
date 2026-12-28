import type { SignedInAccount } from '@/shared/stores/sessionStore'
import type {
  GemExchange,
  GemInventory,
  GemItem,
  GemValueLookup,
  RunProgress,
  RunProgressEvent,
  SteamCookies,
  TurnInRequest,
  TurnInResult,
} from '../types'
import { listen } from '@tauri-apps/api/event'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { invoke } from '@/shared/utils/invoke'

// Event name from src-tauri/src/inventory/gems.rs.
const GEM_RUN_PROGRESS_EVENT = 'gem-run-progress'
// Values are looked up a few at a time, so the first ones show up right away.
const VALUES_PER_LOOKUP = 8
// Known values are only a moment away, so the list waits this long to start out in its final order
const VALUES_WAIT_MS = 1500

export const isTradingCard = (item: GemItem) => item.itemType === 'item_class_2'

// Items with the same one are worth the same. Every card of a game is, so they share it. Mirrors
// `saved_as` in gems.rs.
export const gemValueIdOf = (item: GemItem) => {
  const { appId, itemType, foil } = item.valueKey
  return `${appId}/${isTradingCard(item) ? 'card' : itemType}/${foil}`
}

interface UseGemsOptions {
  // From useInventory - the same session/tier gate and error handling the Items tab uses.
  getSessionArgs: () => { account: SignedInAccount; manualCookies: SteamCookies | null } | null
  toastActionError: (error: unknown) => void
  resolvedSteamId: string | null
  // They have to leave the Items tab too
  onTurnedIn: (assetIds: string[]) => void
  // The gem balance, which other tabs show too, is different now
  onGemsChanged: () => void
}

// The Gems tab's data and actions. Reads the whole inventory when the tab is first opened, since the
// Items tab only has what can be sold.
export const useGems = ({
  getSessionArgs,
  toastActionError,
  resolvedSteamId,
  onTurnedIn,
  onGemsChanged,
}: UseGemsOptions) => {
  const { t } = useTranslation()
  const [inventory, setInventory] = useState<GemInventory | null>(null)
  // By `gemValueIdOf`, `null` for one that couldn't be looked up
  const [values, setValues] = useState<Record<string, number | null>>({})
  const [isLookingUp, setIsLookingUp] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isRunning, setIsRunning] = useState(false)
  const [progress, setProgress] = useState<RunProgress | null>(null)
  const [isCancelling, setIsCancelling] = useState(false)
  const [isExchanging, setIsExchanging] = useState(false)
  // Results of the last run, kept only while there's something in it that didn't work
  const [lastRun, setLastRun] = useState<TurnInResult[] | null>(null)
  const steamIdRef = useRef(resolvedSteamId)
  steamIdRef.current = resolvedSteamId
  const valuesRef = useRef(values)
  valuesRef.current = values
  // Counts up to tell an older lookup that it's no longer wanted
  const lookupRef = useRef(0)
  // Steam can keep listing an item for a moment after it's gone
  const goneRef = useRef(new Set<string>())

  useEffect(() => {
    const unlisten = listen<RunProgressEvent>(GEM_RUN_PROGRESS_EVENT, ({ payload }) => {
      if (steamIdRef.current && payload.steamId !== steamIdRef.current) return
      setProgress({ done: payload.done, total: payload.total })
    })
    return () => {
      lookupRef.current += 1
      unlisten.then(fn => fn())
    }
  }, [])

  const lookUpValues = useCallback(
    async (items: GemItem[]) => {
      lookupRef.current += 1
      const lookup = lookupRef.current
      const wanted = new Map(
        items
          .map(item => [gemValueIdOf(item), item] as const)
          .filter(([id]) => typeof valuesRef.current[id] !== 'number'),
      )
      const queue = [...wanted]
      setIsLookingUp(queue.length > 0)
      while (queue.length > 0) {
        const batch = queue.splice(0, VALUES_PER_LOOKUP)
        try {
          const found = await invoke<GemValueLookup>('get_gem_values', {
            requests: batch.map(([, item]) => ({ ...item.valueKey, isCard: isTradingCard(item) })),
          })
          if (lookup !== lookupRef.current) return
          setValues(previous => ({
            ...previous,
            ...Object.fromEntries(batch.map(([id], index) => [id, found.values[index]])),
          }))
          if (found.isRateLimited) {
            // The rest are shown without a value, and looked up on the next refresh
            setValues(previous => ({
              ...previous,
              ...Object.fromEntries(queue.map(([id]) => [id, null])),
            }))
            toast.warning(t('dashboard.inventoryManager.badges.results.rateLimited'))
            break
          }
        } catch (error) {
          console.error('Error in (get_gem_values):', error)
          if (lookup === lookupRef.current) setIsLookingUp(false)
          return
        }
      }
      setIsLookingUp(false)
    },
    [t],
  )

  // `isQuiet` keeps what's on screen while it loads
  const load = useCallback(
    async (isQuiet = false) => {
      const session = getSessionArgs()
      if (!session) return
      if (!isQuiet) setIsLoading(true)
      try {
        const loaded = await invoke<GemInventory>('get_gem_inventory', { ...session })
        const items = loaded.items
          .map(item => ({
            ...item,
            assetIds: item.assetIds.filter(id => !goneRef.current.has(id)),
          }))
          .filter(item => item.assetIds.length > 0)
        setInventory({ ...loaded, items })
        await Promise.race([
          lookUpValues(items),
          new Promise(resolve => setTimeout(resolve, VALUES_WAIT_MS)),
        ])
      } catch (error) {
        console.error('Error in (get_gem_inventory):', error)
        if (!isQuiet) toastActionError(error)
      } finally {
        setIsLoading(false)
      }
    },
    [getSessionArgs, lookUpValues, toastActionError],
  )

  const turnIn = useCallback(
    async (items: TurnInRequest[]) => {
      const session = getSessionArgs()
      if (!session || items.length === 0) return
      setIsRunning(true)
      setIsCancelling(false)
      setProgress({ done: 0, total: items.length })
      setLastRun(null)
      try {
        const results = await invoke<TurnInResult[]>('turn_into_gems', { ...session, items })
        const gone: string[] = []
        let gems = 0
        for (const { assetId, outcome } of results) {
          if (outcome.status === 'done') {
            gems += outcome.gems
            gone.push(assetId)
          }
        }
        for (const assetId of gone) goneRef.current.add(assetId)
        onTurnedIn(gone)
        onGemsChanged()
        if (gems > 0) {
          toast.success(
            t('dashboard.inventoryManager.gems.received', { gems: gems.toLocaleString() }),
          )
        }
        if (gone.length < results.length) setLastRun(results)
        await load(true)
      } catch (error) {
        console.error('Error in (turn_into_gems):', error)
        toastActionError(error)
      } finally {
        setIsRunning(false)
        setIsCancelling(false)
        setProgress(null)
      }
    },
    [getSessionArgs, load, onTurnedIn, onGemsChanged, t, toastActionError],
  )

  const cancel = useCallback(async () => {
    const session = getSessionArgs()
    if (!session) return
    setIsCancelling(true)
    try {
      await invoke('cancel_turn_into_gems', { account: session.account })
    } catch (error) {
      console.error('Error in (cancel_turn_into_gems):', error)
      setIsCancelling(false)
    }
  }, [getSessionArgs])

  const exchange = useCallback(
    async (kind: GemExchange, sacks: number) => {
      const session = getSessionArgs()
      if (!session) return
      setIsExchanging(true)
      try {
        await invoke('exchange_gems', { ...session, exchange: kind, sacks })
      } catch (error) {
        console.error('Error in (exchange_gems):', error)
        toastActionError(error)
      } finally {
        // Also after an error, since part of it may have gone through
        onGemsChanged()
        await load(true)
        setIsExchanging(false)
      }
    },
    [getSessionArgs, load, onGemsChanged, toastActionError],
  )

  return {
    inventory,
    values,
    isLookingUp,
    isLoading,
    isRunning,
    progress,
    isCancelling,
    isExchanging,
    lastRun,
    load,
    turnIn,
    cancel,
    exchange,
    dismissLastRun: () => setLastRun(null),
  }
}
