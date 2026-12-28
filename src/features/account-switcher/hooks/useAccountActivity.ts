import type { AutoIdleEntry } from '@/features/auto-idle/types'
import type { HistoryCounts } from '@/features/stats/types'
import type { AccountKey } from '@/shared/stores/sessionStore'
import type { AccountActivity } from '../types'
import { useCallback, useEffect, useState } from 'react'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { invoke } from '@/shared/utils/invoke'

const ACTIVITY_INTERVAL_MS = 4000
// The backend counts idle time once a minute
const TODAY_INTERVAL_MS = 60 * 1000

// What every signed-in account is doing, while the overview is open. Asks the backend instead of reading
// the feature stores, because those only follow an account once it has been switched to.
export const useAccountActivity = () => {
  const accounts = useSessionStore(state => state.accounts)
  const [activity, setActivity] = useState<Record<AccountKey, AccountActivity>>({})
  const [today, setToday] = useState<Record<AccountKey, HistoryCounts>>({})

  const refresh = useCallback(async () => {
    await Promise.all(
      Object.entries(accounts).map(async ([key, account]) => {
        try {
          const [farming, unlocker, claims, isAutoIdleRunning, unlockerQueue, autoIdleQueue] =
            await Promise.all([
              invoke<AccountActivity['farming']>('get_farming_state', { account }),
              invoke<AccountActivity['unlocker']>('get_achievement_unlocker_state', { account }),
              invoke<AccountActivity['claims']>('get_idle_claims', { account }),
              invoke<boolean>('get_auto_idle_running', { account }),
              invoke<unknown[]>('get_achievement_unlocker_queue', { account }),
              invoke<AutoIdleEntry[]>('get_auto_idle_list', { account }),
            ])
          setActivity(prev => ({
            ...prev,
            [key]: {
              farming,
              unlocker,
              claims,
              isAutoIdleRunning,
              unlockerQueueLength: unlockerQueue.length,
              autoIdleQueueLength: autoIdleQueue.filter(game => game.enabled).length,
            },
          }))
        } catch {
          // Its session is gone or still signing in, which its card says by itself
          setActivity(prev => {
            const next = { ...prev }
            delete next[key]
            return next
          })
        }
      }),
    )
  }, [accounts])

  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, ACTIVITY_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [refresh])

  useEffect(() => {
    const load = () => {
      for (const [key, account] of Object.entries(accounts)) {
        invoke<HistoryCounts>('get_history_today', { account })
          .then(counts => setToday(prev => ({ ...prev, [key]: counts })))
          .catch(() => {})
      }
    }
    load()
    const timer = setInterval(load, TODAY_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [accounts])

  return { activity, today, refresh }
}
