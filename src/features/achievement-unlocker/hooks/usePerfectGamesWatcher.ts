import type { PerfectGame } from '../types'
import { listen } from '@tauri-apps/api/event'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { logFrontendInfo } from '@/shared/utils/frontendLogging'
import { invoke } from '@/shared/utils/invoke'
import { sendNativeNotification } from '@/shared/utils/nativeNotification'

// Matches src-tauri/src/perfect_games/mod.rs's PERFECT_GAMES_CHANGED_EVENT constant.
const PERFECT_GAMES_CHANGED_EVENT = 'perfect-games-changed'

// Only decides how late an unlock can start once its wait is over. Finding games doesn't depend on it.
const CHECK_INTERVAL_MS = 30 * 60 * 1000

// A big update day shouldn't fill the screen
const MAX_NOTIFICATIONS = 3

// Mounted once in DashboardShell. Has the backend act on finished games that gained achievements, for
// every signed-in account (see src-tauri/src/perfect_games), and tells the user about new ones.
export const usePerfectGamesWatcher = () => {
  const { t } = useTranslation()
  const accounts = useSessionStore(state => state.accounts)

  useEffect(() => {
    let isCancelled = false
    // One at a time, so the same find can't be announced by two overlapping checks
    let running = Promise.resolve()

    const checkAll = async () => {
      for (const account of Object.values(accounts)) {
        if (isCancelled) return
        try {
          const found = await invoke<PerfectGame[]>('check_perfect_games', { account })
          if (found.length === 0) continue
          logFrontendInfo('usePerfectGamesWatcher', 'finished games got new achievements', {
            appIds: found.map(game => game.appId),
          })
          for (const game of found.slice(0, MAX_NOTIFICATIONS)) {
            await sendNativeNotification(
              game.name,
              t('dashboard.achievementUnlocker.settings.perfectGames.notification'),
            )
          }
        } catch (error) {
          console.error('Error in (check_perfect_games):', error)
        }
      }
    }
    const check = () => {
      running = running.then(checkAll)
    }

    check()
    const timer = setInterval(check, CHECK_INTERVAL_MS)
    const unlisten = listen(PERFECT_GAMES_CHANGED_EVENT, check)
    return () => {
      isCancelled = true
      clearInterval(timer)
      unlisten.then(stop => stop())
    }
  }, [accounts, t])
}
