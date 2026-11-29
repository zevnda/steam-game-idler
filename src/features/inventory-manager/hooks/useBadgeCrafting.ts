import type { SignedInAccount } from '@/shared/stores/sessionStore'
import type {
  BadgeCraftRequest,
  BadgeCraftResult,
  BadgeCraftSummary,
  BadgeKey,
  BadgeProgressEvent,
  BadgeScanResult,
  CraftableBadge,
  SteamCookies,
} from '../types'
import { listen } from '@tauri-apps/api/event'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { invoke } from '@/shared/utils/invoke'

// Event names from src-tauri/src/inventory/badges.rs.
const BADGE_SCAN_PROGRESS_EVENT = 'badge-scan-progress'
const BADGE_CRAFT_PROGRESS_EVENT = 'badge-craft-progress'

// Steam gives 100 XP for every badge level, regular or foil.
export const XP_PER_BADGE_LEVEL = 100

export const badgeKeyOf = (badge: BadgeKey) => `${badge.appId}:${badge.foil ? 'foil' : 'regular'}`

interface SessionArgs {
  account: SignedInAccount
  manualCookies: SteamCookies | null
}

interface UseBadgeCraftingOptions {
  // From useInventory - the same session/tier gate and error handling the Items tab uses.
  getSessionArgs: () => SessionArgs | null
  toastActionError: (error: unknown) => void
  resolvedSteamId: string | null
  // Crafting uses up cards and drops reward items, so the Items tab has to reload afterwards.
  onInventoryChanged: () => void
}

export interface BadgeProgress {
  done: number
  total: number
}

// Applies a finished run to the list on screen without a fresh scan: a crafted badge moves up by the
// levels crafted (dropping out once nothing's left to craft), and a "nothing to craft" skip means the
// set's gone. Anything else is left as it was, so a failed or cancelled badge can simply be retried.
const applyResults = (badges: CraftableBadge[], results: BadgeCraftResult[]) => {
  const byKey = new Map(results.map(result => [badgeKeyOf(result), result.outcome]))
  return badges.flatMap(badge => {
    const outcome = byKey.get(badgeKeyOf(badge))
    if (outcome?.status === 'skipped' && outcome.reason === 'nothingToCraft') return []
    if (outcome?.status !== 'crafted') return [badge]
    const craftableLevels = badge.craftableLevels - outcome.levels
    if (craftableLevels <= 0) return []
    return [{ ...badge, currentLevel: outcome.newLevel, craftableLevels }]
  })
}

// The Badges tab's data and actions: finding craftable badges, crafting them, cancelling a run, and
// the "Craft all" list's remembered unticked badges. Scans only when asked (the tab's first open,
// or a manual rescan) - each scan reads one Steam page per craftable game, so it isn't run on every
// visit to the Items tab.
export const useBadgeCrafting = ({
  getSessionArgs,
  toastActionError,
  resolvedSteamId,
  onInventoryChanged,
}: UseBadgeCraftingOptions) => {
  const { t } = useTranslation()
  const [badges, setBadges] = useState<CraftableBadge[]>([])
  const [failedAppIds, setFailedAppIds] = useState<number[]>([])
  const [hasScanned, setHasScanned] = useState(false)
  const [isScanning, setIsScanning] = useState(false)
  const [scanProgress, setScanProgress] = useState<BadgeProgress | null>(null)
  const [isCrafting, setIsCrafting] = useState(false)
  const [craftProgress, setCraftProgress] = useState<BadgeProgress | null>(null)
  const [isCancelling, setIsCancelling] = useState(false)
  const [lastRun, setLastRun] = useState<BadgeCraftSummary | null>(null)
  const [exclusions, setExclusions] = useState<BadgeKey[]>([])
  const steamIdRef = useRef(resolvedSteamId)
  steamIdRef.current = resolvedSteamId

  // Both events carry the account's SteamID64 - ignore another account's run.
  useEffect(() => {
    const isOurs = (payload: BadgeProgressEvent) =>
      !steamIdRef.current || payload.steamId === steamIdRef.current
    const unlistenScan = listen<BadgeProgressEvent>(BADGE_SCAN_PROGRESS_EVENT, ({ payload }) => {
      if (isOurs(payload)) setScanProgress({ done: payload.done, total: payload.total })
    })
    const unlistenCraft = listen<BadgeProgressEvent>(BADGE_CRAFT_PROGRESS_EVENT, ({ payload }) => {
      if (isOurs(payload)) setCraftProgress({ done: payload.done, total: payload.total })
    })
    return () => {
      unlistenScan.then(unlisten => unlisten())
      unlistenCraft.then(unlisten => unlisten())
    }
  }, [])

  const scan = useCallback(async () => {
    const session = getSessionArgs()
    if (!session) return
    setIsScanning(true)
    setScanProgress(null)
    setLastRun(null)
    try {
      const [result, excluded] = await Promise.all([
        invoke<BadgeScanResult>('scan_craftable_badges', { ...session }),
        invoke<BadgeKey[]>('get_badge_craft_exclusions', { account: session.account }),
      ])
      setBadges(result.badges)
      setFailedAppIds(result.failedAppIds)
      setExclusions(excluded)
      setHasScanned(true)
    } catch (error) {
      console.error('Error in (scan_craftable_badges):', error)
      toastActionError(error)
    } finally {
      setIsScanning(false)
      setScanProgress(null)
    }
  }, [getSessionArgs, toastActionError])

  const craft = useCallback(
    async (requests: BadgeCraftRequest[]) => {
      if (requests.length === 0) return
      const session = getSessionArgs()
      if (!session) return
      setIsCrafting(true)
      setIsCancelling(false)
      setCraftProgress({ done: 0, total: requests.length })
      setLastRun(null)
      try {
        const summary = await invoke<BadgeCraftSummary>('craft_badges', {
          ...session,
          badges: requests,
        })
        const crafted = summary.results.filter(result => result.outcome.status === 'crafted')
        const levels = crafted.reduce(
          (sum, result) => sum + (result.outcome.status === 'crafted' ? result.outcome.levels : 0),
          0,
        )
        const notCrafted = summary.results.length - crafted.length

        if (crafted.length > 0) {
          toast.success(
            t('dashboard.inventoryManager.badges.toasts.crafted', {
              count: crafted.length,
              xp: levels * XP_PER_BADGE_LEVEL,
            }),
          )
        }
        if (notCrafted > 0) {
          toast.warning(t('dashboard.inventoryManager.badges.results.title', { count: notCrafted }))
        }

        setBadges(current => applyResults(current, summary.results))
        if (crafted.length > 0) onInventoryChanged()
        // The per-badge breakdown is only worth showing when something didn't go through.
        setLastRun(notCrafted > 0 ? summary : null)
      } catch (error) {
        console.error('Error in (craft_badges):', error)
        toastActionError(error)
      } finally {
        setIsCrafting(false)
        setIsCancelling(false)
        setCraftProgress(null)
      }
    },
    [getSessionArgs, onInventoryChanged, t, toastActionError],
  )

  const cancel = useCallback(async () => {
    const session = getSessionArgs()
    if (!session) return
    setIsCancelling(true)
    try {
      await invoke('cancel_badge_crafting', { account: session.account })
    } catch (error) {
      console.error('Error in (cancel_badge_crafting):', error)
      setIsCancelling(false)
    }
  }, [getSessionArgs])

  const setExcluded = useCallback(
    async (badge: BadgeKey, excluded: boolean) => {
      const session = getSessionArgs()
      if (!session) return
      try {
        setExclusions(
          await invoke<BadgeKey[]>('set_badge_craft_excluded', {
            account: session.account,
            badge,
            excluded,
          }),
        )
      } catch (error) {
        console.error('Error in (set_badge_craft_excluded):', error)
      }
    },
    [getSessionArgs],
  )

  return {
    badges,
    failedAppIds,
    hasScanned,
    isScanning,
    scanProgress,
    isCrafting,
    craftProgress,
    isCancelling,
    lastRun,
    exclusions,
    scan,
    craft,
    cancel,
    setExcluded,
    dismissLastRun: () => setLastRun(null),
  }
}
