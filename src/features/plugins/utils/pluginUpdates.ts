import type { ListedPlugin, Plugin } from '@/shared/stores/pluginsStore'
import { isPluginIncluded } from '../hooks/usePluginTier'
import { pluginUpdateFor } from '@/shared/stores/pluginsStore'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'

// Whether an update can be installed without asking. Every version is reviewed and signed before it's in
// the list, so all that's left to ask about is what a plugin may do: anything it couldn't do before, and
// every update of one that could cost somebody their account.
export const canUpdateItself = (
  { enabled, folder, signed, revoked, permissions }: Plugin,
  update: ListedPlugin,
) =>
  // Installing turns a plugin on, so one that's off has to stay as it is.
  enabled &&
  !folder &&
  signed &&
  !revoked &&
  isPluginIncluded(update.pro, useSubscriptionStore.getState().subscriptionTier) &&
  update.permissions.every(
    ({ permission, risk }) =>
      risk !== 'dangerous' && permissions.some(accepted => accepted.permission === permission),
  )

// Whether any plugin has an update that the user has to install. One that's off can wait.
export const hasUpdateToInstall = (
  plugins: Plugin[],
  list: ListedPlugin[] | null,
  autoUpdates: boolean,
) =>
  plugins.some(plugin => {
    const update = plugin.enabled && pluginUpdateFor(plugin, list)
    return update && !(autoUpdates && canUpdateItself(plugin, update))
  })
