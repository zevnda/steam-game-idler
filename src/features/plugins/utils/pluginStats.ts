import type { PluginStats } from '@/shared/stores/pluginsStore'
import { usePluginsStore } from '@/shared/stores/pluginsStore'
import { logFrontendWarn } from '@/shared/utils/frontendLogging'
import { invoke } from '@/shared/utils/invoke'

const STATS_URL = 'https://api.steamgameidler.com/api/plugin-stats'

const warn = (message: string, error: unknown) =>
  logFrontendWarn('pluginStats', message, { error: String(error) })

// How often each plugin was installed and what people think of it. Only extra information, so a
// failure leaves it out.
export async function loadPluginStats() {
  try {
    const response = await fetch(STATS_URL)
    if (!response.ok) throw new Error(`status ${response.status}`)
    const { plugins } = (await response.json()) as { plugins: Record<string, PluginStats> }
    usePluginsStore.getState().setStats(plugins)
  } catch (error) {
    warn('could not load the plugin stats', error)
  }
}

// The server keeps a one-way hash made from the device and the plugin together, so a device counts
// once per plugin and nobody can see which plugins it has.
async function send(pluginId: string, stars?: number) {
  const deviceFingerprint = await invoke<string>('get_device_fingerprint')
  const response = await fetch(STATS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pluginId, deviceFingerprint, stars }),
  })
  if (!response.ok) throw new Error(`status ${response.status}`)
}

export async function countInstall(pluginId: string) {
  // Working on the app isn't using it.
  if (process.env.NODE_ENV === 'development') return
  await send(pluginId).catch(error => warn('could not count an install', error))
}

export async function ratePlugin(pluginId: string, stars: number) {
  await send(pluginId, stars)
  usePluginsStore.getState().setRating(pluginId, stars)
}
