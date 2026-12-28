import type { ProTier } from '@/shared/utils/subscriptionAccess'
import { useEffect } from 'react'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'
import { invoke } from '@/shared/utils/invoke'
import { hasCasualAccess, hasGamerAccess } from '@/shared/utils/subscriptionAccess'

// LICENSE NOTICE (Elastic License 2.0): this decides which plugins a plan includes, and is part of the
// app's license key functionality. The license forbids disabling or circumventing it.

// `pro` is the plan a plugin needs, null for one that's for everyone.
export const isPluginIncluded = (pro: ProTier, tier: ProTier) => {
  if (pro === 'gamer') return hasGamerAccess(tier)
  if (pro === 'casual') return hasCasualAccess(tier)
  return true
}

export const useIsPluginIncluded = (pro: ProTier) =>
  useSubscriptionStore(state => isPluginIncluded(pro, state.subscriptionTier))

// Tells the backend about the user's plan, which starts and stops the plugins that need one. Mounted
// once in DashboardShell. Null is "not checked yet", when there's nothing to tell.
export const usePluginTierSync = () => {
  const subscriptionTier = useSubscriptionStore(state => state.subscriptionTier)
  const isSubscribed = useSubscriptionStore(state => state.isSubscribed)

  useEffect(() => {
    if (isSubscribed === null) return
    invoke('set_plugin_tier', { tier: subscriptionTier }).catch(error =>
      console.error('Error in (set_plugin_tier):', error),
    )
  }, [isSubscribed, subscriptionTier])
}
