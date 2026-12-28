import type {
  AchievementData,
  AchievementDto,
  SetAchievementsResult,
} from '@/features/achievement-manager/types'
import type { AchievementRun } from '../types'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { errorMessageKey } from '@/features/achievement-manager/utils/errorMessageKey'
import { useGamesListStore } from '@/shared/stores/gamesListStore'
import { usePlatformStore } from '@/shared/stores/platformStore'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { invoke } from '@/shared/utils/invoke'
import { showErrorToast } from '@/shared/utils/showErrorToast'

// What SGI unlocked and locked, newest first, and undoing it. The saved history only has achievement
// ids, so names and icons come from Steam when a run is opened, along with whether each achievement is
// still the way the run left it.
export const useAchievementHistory = (appId: number | undefined, onUndone?: () => void) => {
  const { t, i18n } = useTranslation()
  const account = useSessionStore(state => state.account)
  const currentOs = usePlatformStore(state => state.currentOs)
  const hiddenGames = useGamesListStore(state => state.hiddenGames)
  const [allRuns, setAllRuns] = useState<AchievementRun[] | null>(null)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [achievements, setAchievements] = useState<Record<number, Map<string, AchievementDto>>>({})
  const [undoingRunId, setUndoingRunId] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!account) return
    setErrorCode(null)
    try {
      setAllRuns(
        await invoke<AchievementRun[]>('get_achievement_history', {
          account,
          appId: appId ?? null,
        }),
      )
    } catch (error) {
      console.error('Error in (get_achievement_history):', error)
      setErrorCode(String(error))
    }
  }, [account, appId])

  useEffect(() => {
    load()
  }, [load])

  const runs = useMemo(() => {
    if (!allRuns) return null
    const hiddenAppIds = new Set(hiddenGames.map(game => game.appId))
    return allRuns.filter(run => !hiddenAppIds.has(run.appId))
  }, [allRuns, hiddenGames])

  const loadAchievements = async (gameAppId: number) => {
    if (!account || achievements[gameAppId]) return
    try {
      const data = await invoke<AchievementData>('get_achievement_data', {
        account,
        appId: gameAppId,
        locale: i18n.language,
      })
      setAchievements(prev => ({
        ...prev,
        [gameAppId]: new Map(data.achievements.map(item => [item.id, item])),
      }))
    } catch (error) {
      // The run still opens, with ids instead of names.
      console.error('Error in (get_achievement_data) for achievement history:', error)
      setAchievements(prev => ({ ...prev, [gameAppId]: new Map() }))
    }
  }

  // For a single game there's only one to load, and then every run can show whether it's been undone.
  useEffect(() => {
    if (appId !== undefined) loadAchievements(appId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appId])

  const undo = async (run: AchievementRun, achievementIds: string[]) => {
    if (!account) return
    setUndoingRunId(run.id)
    try {
      const result = await invoke<SetAchievementsResult>('undo_achievement_changes', {
        account,
        runId: run.id,
        achievementIds,
      })
      const undone = new Set(result.succeeded)
      setAllRuns(
        prev =>
          prev?.map(item =>
            item.id === run.id
              ? {
                  ...item,
                  changes: item.changes.map(change =>
                    undone.has(change.id) ? { ...change, undone: true } : change,
                  ),
                }
              : item,
          ) ?? null,
      )
      // Other runs may have changed the same achievements, and can or can't be undone depending on this.
      setAchievements(prev => {
        const known = prev[run.appId]
        if (!known) return prev
        const updated = [...known].map(
          ([id, item]) =>
            [id, undone.has(id) ? { ...item, achieved: !run.unlocked } : item] as const,
        )
        return { ...prev, [run.appId]: new Map(updated) }
      })
      if (undone.size > 0) {
        toast.success(
          t(
            run.unlocked
              ? 'dashboard.achievements.toasts.bulkLocked'
              : 'dashboard.achievements.toasts.bulkUnlocked',
            { count: undone.size },
          ),
        )
        onUndone?.()
      }
      if (result.failed.length > 0) {
        toast.danger(t('dashboard.achievements.toasts.applyPartialFailure'))
      }
    } catch (error) {
      console.error('Error in (undo_achievement_changes):', error)
      const code = String(error)
      showErrorToast(t(errorMessageKey(code, currentOs), { code }), code, t('common.learnMore'))
    } finally {
      setUndoingRunId(null)
    }
  }

  // Something else, like the game itself, may have changed it back since.
  const canUndo = (run: AchievementRun, achievementId: string) => {
    const change = run.changes.find(item => item.id === achievementId)
    const current = achievements[run.appId]?.get(achievementId)
    return !change?.undone && (!current || current.achieved === run.unlocked)
  }

  return { runs, errorCode, achievements, undoingRunId, load, loadAchievements, undo, canUndo }
}
