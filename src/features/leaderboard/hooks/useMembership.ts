import { listen } from '@tauri-apps/api/event'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LEADERBOARD_CHANGED_EVENT } from './useBoards'
import { toast } from '@heroui/react'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'
import { logFrontendInfo } from '@/shared/utils/frontendLogging'
import { invoke } from '@/shared/utils/invoke'

const REFRESH_INTERVAL_MS = 10 * 60 * 1000

// Mirrors src-tauri/src/leaderboard/commands.rs::Membership
interface Membership {
  id: string | null
}

// Whether the active account is on the leaderboard, and joining and leaving it. `id` is what the
// boards call it: undefined while that isn't known, null if it hasn't joined.
export const useMembership = () => {
  const { t } = useTranslation()
  const account = useSessionStore(state => state.account)
  const accountKey = account ? getAccountKey(account) : null
  const [loaded, setLoaded] = useState<{ accountKey: string; id: string | null } | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  const refresh = useCallback(async () => {
    if (!account || !accountKey) return
    try {
      const { id } = await invoke<Membership>('get_leaderboard_membership', { account })
      setLoaded({ accountKey, id })
    } catch (error) {
      console.error('Error in (get_leaderboard_membership):', error)
    }
  }, [account, accountKey])

  useEffect(() => {
    refresh()
    // The backend also sends new scores when it's asked this, so they arrive sooner while somebody is
    // watching. Not for a window nobody can see, since what the server may write in a day is limited.
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, REFRESH_INTERVAL_MS)
    const unlisten = listen(LEADERBOARD_CHANGED_EVENT, refresh)
    return () => {
      clearInterval(timer)
      unlisten.then(stop => stop())
    }
  }, [refresh])

  // Resolves to whether it worked. The change itself arrives through the event.
  const run = async (command: 'join_leaderboard' | 'leave_leaderboard') => {
    setIsBusy(true)
    try {
      await invoke(command, { account })
      logFrontendInfo('useMembership', command)
      await refresh()
      return true
    } catch (error) {
      console.error(`Error in (${command}):`, error)
      const code = String(error)
      toast.danger(
        code === 'leaderboard_removed'
          ? t('dashboard.leaderboard.removed')
          : t('common.errors.generic', { code }),
      )
      return false
    } finally {
      setIsBusy(false)
    }
  }

  return {
    id: loaded?.accountKey === accountKey ? loaded?.id : undefined,
    // Joining needs a Steam session of SGI's own
    canJoin: account?.mode === 'agent',
    isBusy,
    join: () => run('join_leaderboard'),
    leave: () => run('leave_leaderboard'),
  }
}
