import type { Plugin, PluginInstance } from '@/shared/stores/pluginsStore'
import { listen } from '@tauri-apps/api/event'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { loadPluginList } from '../utils/loadPluginList'
import { translateManifest } from '../utils/translateManifest'
import { usePluginsStore } from '@/shared/stores/pluginsStore'
import { logFrontendWarn } from '@/shared/utils/frontendLogging'
import { invoke } from '@/shared/utils/invoke'

// Matches PLUGIN_EVENT in src-tauri/src/plugins/api.rs.
export const PLUGIN_EVENT = 'plugin-event'

export type PluginEventPayload =
  | { kind: 'changed' }
  | {
      kind: 'state'
      pluginId: string
      account: string | null
      data: Pick<PluginInstance, 'badge' | 'running' | 'status'>
    }
  | { kind: 'openLink'; pluginId: string; account: string | null; data: { url: string } }
  | {
      kind: 'startFeature'
      pluginId: string
      account: string | null
      data: { id: number; feature: 'cardFarming' | 'achievementUnlocker' | 'autoIdle' }
    }
  | {
      kind: 'message'
      pluginId: string
      account: string | null
      data: { event: string; data: unknown }
    }

const UPDATE_CHECK_MS = 6 * 60 * 60 * 1000

// Keeps `pluginsStore` matching the backend. Mounted once in DashboardShell, so the sidebar's plugin
// items stay current on every page, and in each plugin window, which leaves looking for updates to the
// main one.
export const usePluginsSync = ({ checksForUpdates = true } = {}) => {
  const { language } = useTranslation().i18n

  // For the plugins' background scripts. Their pages hear it from PluginFrame.
  useEffect(() => {
    invoke('set_plugin_language', { language }).catch(error =>
      logFrontendWarn('usePluginsSync', 'could not pass on the language', { error: String(error) }),
    )
  }, [language])

  useEffect(() => {
    const { setPlugins, setInstance } = usePluginsStore.getState()
    const refresh = () =>
      invoke<Plugin[]>('get_plugins')
        .then(plugins =>
          setPlugins(
            plugins.map(plugin => ({
              ...plugin,
              manifest: translateManifest(plugin.manifest, language),
            })),
          ),
        )
        .catch(error =>
          logFrontendWarn('usePluginsSync', 'could not read the installed plugins', {
            error: String(error),
          }),
        )

    const unlisten = listen<PluginEventPayload>(PLUGIN_EVENT, ({ payload }) => {
      if (payload.kind === 'changed') void refresh()
      if (payload.kind === 'state') setInstance(payload.pluginId, payload.account, payload.data)
    })
    // For the update buttons. Nothing is asked for while there's nothing to update: the list is
    // otherwise only read when the Plugins page is opened.
    const checkForUpdates = () => {
      if (usePluginsStore.getState().plugins.length > 0) void loadPluginList(true)
    }
    void refresh().then(() => checksForUpdates && checkForUpdates())
    const timer = checksForUpdates ? setInterval(checkForUpdates, UPDATE_CHECK_MS) : undefined
    return () => {
      clearInterval(timer)
      unlisten.then(fn => fn())
    }
  }, [checksForUpdates, language])
}
