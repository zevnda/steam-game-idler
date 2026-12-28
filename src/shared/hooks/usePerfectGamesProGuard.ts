import type { AchievementUnlockerSettings } from '@/features/achievement-unlocker/types'
import { useEffect } from 'react'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'
import { invoke } from '@/shared/utils/invoke'
import { hasGamerAccess } from '@/shared/utils/subscriptionAccess'

// Mounted once in DashboardShell next to useAutoIdleRotationProGuard, for the same reason: the backend
// acts on the saved setting, so once a downgrade is confirmed the setting itself has to go back to what
// everyone can use, which is being told.
export const usePerfectGamesProGuard = () => {
  const accounts = useSessionStore(state => state.accounts)
  const subscriptionTier = useSubscriptionStore(state => state.subscriptionTier)
  const isSubscribed = useSubscriptionStore(state => state.isSubscribed)

  useEffect(() => {
    if (isSubscribed === null || hasGamerAccess(subscriptionTier)) return

    Object.values(accounts).forEach(async account => {
      try {
        const settings = await invoke<AchievementUnlockerSettings>(
          'get_achievement_unlocker_settings',
          { account },
        )
        if (settings.perfectGames === 'off' || settings.perfectGames === 'notify') return

        await invoke('set_achievement_unlocker_settings', {
          account,
          settings: { ...settings, perfectGames: 'notify' },
        })
      } catch (error) {
        console.error('Error in (set_achievement_unlocker_settings) for perfect games:', error)
      }
    })
  }, [accounts, isSubscribed, subscriptionTier])
}
