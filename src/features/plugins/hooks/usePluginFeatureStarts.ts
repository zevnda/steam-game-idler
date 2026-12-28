import type { AchievementUnlockerSettings } from '@/features/achievement-unlocker/types'
import type { SteamCookiesLike } from '@/shared/stores/steamCookiesStore'
import type { PluginEventPayload } from './usePluginsSync'
import { listen } from '@tauri-apps/api/event'
import { useEffect } from 'react'
import { PLUGIN_EVENT } from './usePluginsSync'
import { resolveMaxConcurrentGames } from '@/features/achievement-unlocker/utils/resolveMaxConcurrentGames'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'
import { invoke } from '@/shared/utils/invoke'
import { canResolveCookiesAutomatically } from '@/shared/utils/subscriptionAccess'

type StartRequest = Extract<PluginEventPayload, { kind: 'startFeature' }>

// Resolves to a code if it couldn't be started. Each one does what the feature's own Start button
// does, limits included, so a plugin can't start more than the user could.
async function startFeature({ account: username, data }: StartRequest) {
  const account = { mode: 'agent', username }
  // Read now, not when the hook mounted, so a plan that has ended counts straight away.
  const { subscriptionTier } = useSubscriptionStore.getState()

  if (data.feature === 'cardFarming') {
    const manualCookies = await invoke<SteamCookiesLike | null>('get_steam_credentials', {
      account,
    })
    if (!canResolveCookiesAutomatically(manualCookies !== null, subscriptionTier)) {
      return 'needs_cookies'
    }
    await invoke('start_farming', { account, manualCookies })
  } else if (data.feature === 'achievementUnlocker') {
    const settings = await invoke<AchievementUnlockerSettings>(
      'get_achievement_unlocker_settings',
      { account },
    )
    const maxConcurrentGames = resolveMaxConcurrentGames(subscriptionTier, settings.multipleGames)
    await invoke('start_achievement_unlocker', { account, maxConcurrentGames })
  } else {
    await invoke('start_auto_idle_games', { account })
  }
  return null
}

// Starts SGI's own features when a plugin asks (`sgi.features.start`). Here rather than in the
// backend because this is where what a plan includes is decided. Mounted once in DashboardShell.
export const usePluginFeatureStarts = () => {
  useEffect(() => {
    const unlisten = listen<PluginEventPayload>(PLUGIN_EVENT, async ({ payload }) => {
      if (payload.kind !== 'startFeature') return
      const problem = await startFeature(payload).catch(error => String(error))
      await invoke('plugin_feature_answer', { id: payload.data.id, problem })
    })
    return () => {
      unlisten.then(fn => fn())
    }
  }, [])
}
