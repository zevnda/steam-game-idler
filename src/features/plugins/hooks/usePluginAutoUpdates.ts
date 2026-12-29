import type { Plugin } from '@/shared/stores/pluginsStore'
import type { PluginInspection } from '../components/InstallPluginDialog'
import { getAllWebviewWindows } from '@tauri-apps/api/webviewWindow'
import { useEffect } from 'react'
import { canUpdateItself } from '../utils/pluginUpdates'
import Router, { useRouter } from 'next/router'
import { pluginUpdateFor, usePluginsStore } from '@/shared/stores/pluginsStore'
import { logFrontendInfo, logFrontendWarn } from '@/shared/utils/frontendLogging'
import { invoke } from '@/shared/utils/invoke'

// Matches LABEL in src-tauri/src/plugins/windows.rs. A window's name doesn't say which plugin it's of.
const WINDOW_LABEL = 'plugin-'

let isUpdating = false

// An update starts the plugin again, which would throw away what the user is typing in it.
const isInUse = async (pluginId: string) => {
  if (Router.pathname === '/dashboard/plugin' && Router.query.id === pluginId) return true
  const windows = await getAllWebviewWindows()
  return windows.some(({ label }) => label.startsWith(WINDOW_LABEL))
}

async function update(plugin: Plugin) {
  const { id } = plugin.manifest
  const listed = pluginUpdateFor(plugin, usePluginsStore.getState().list)
  if (!listed || !canUpdateItself(plugin, listed) || (await isInUse(id))) return

  const path = await invoke<string>('download_plugin', { pluginId: id })
  const { manifest, permissions, signed } = await invoke<PluginInspection>('inspect_plugin', {
    path,
  })
  // The list said so already, but the file is what counts. The user may have changed something since, too.
  const { plugins, autoUpdates } = usePluginsStore.getState()
  const isStillOn = plugins.some(({ manifest, enabled }) => manifest.id === id && enabled)
  if (!signed || permissions.some(permission => permission.new)) return
  if (!isStillOn || !autoUpdates || (await isInUse(id))) return

  await invoke('install_plugin', {
    path,
    accepted: permissions.map(({ permission }) => permission),
  })
  logFrontendInfo('usePluginAutoUpdates', 'updated a plugin', {
    id,
    from: plugin.manifest.version,
    to: manifest.version,
  })
}

async function updateAll() {
  if (isUpdating) return
  isUpdating = true
  for (const plugin of usePluginsStore.getState().plugins) {
    // One failing doesn't keep the rest. It's tried again the next time.
    await update(plugin).catch(error =>
      logFrontendWarn('usePluginAutoUpdates', 'could not update a plugin', {
        id: plugin.manifest.id,
        error: String(error),
      }),
    )
  }
  isUpdating = false
}

// Installs plugin updates that don't need asking about, whenever the list has been read again or the user
// leaves a plugin's page. Mounted once in DashboardShell.
export const usePluginAutoUpdates = () => {
  const router = useRouter()
  const openId = router.pathname === '/dashboard/plugin' ? router.query.id : null
  const list = usePluginsStore(state => state.list)
  const loaded = usePluginsStore(state => state.loaded)
  const autoUpdates = usePluginsStore(state => state.autoUpdates)

  useEffect(() => {
    if (list && loaded && autoUpdates) void updateAll()
  }, [list, loaded, autoUpdates, openId])
}
