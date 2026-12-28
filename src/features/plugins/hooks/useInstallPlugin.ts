import type { ProTier } from '@/shared/utils/subscriptionAccess'
import type { PluginInspection } from '../components/InstallPluginDialog'
import { open } from '@tauri-apps/plugin-dialog'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { translateManifest } from '../utils/translateManifest'
import { isPluginIncluded } from './usePluginTier'
import { toast } from '@heroui/react'
import { usePluginsStore } from '@/shared/stores/pluginsStore'
import { useProModalStore } from '@/shared/stores/proModalStore'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'
import { invoke } from '@/shared/utils/invoke'

// Shows the plans instead when a plugin needs one the user doesn't have. The backend refuses it too.
const offerPlan = (pro: ProTier) => {
  if (isPluginIncluded(pro, useSubscriptionStore.getState().subscriptionTier)) return false
  useProModalStore.getState().openWithTier(pro)
  return true
}

// The ways to get a plugin, up to the point where the user is asked to allow it. Pass
// `inspection` to InstallPluginDialog, which does the rest.
export const useInstallPlugin = () => {
  const { t, i18n } = useTranslation()
  const [inspection, setInspection] = useState<PluginInspection | null>(null)
  // The approved plugin being downloaded.
  const [downloading, setDownloading] = useState<string | null>(null)

  const inspect = async (getPath: () => Promise<string | null>) => {
    try {
      const path = await getPath()
      if (!path) return
      const result = await invoke<Omit<PluginInspection, 'path'>>('inspect_plugin', { path })
      if (offerPlan(result.manifest.pro)) return
      setInspection({
        ...result,
        manifest: translateManifest(result.manifest, i18n.language),
        path,
      })
    } catch (error) {
      toast.danger(t('dashboard.plugins.failed', { error: String(error) }))
    }
  }

  const installFile = () =>
    inspect(() => open({ multiple: false, filters: [{ name: 'SGI plugin', extensions: ['sgi'] }] }))

  // Development builds only: the backend refuses it anywhere else.
  const installFolder = () => inspect(() => open({ directory: true }))

  const installListed = async (pluginId: string) => {
    const listed = usePluginsStore.getState().list?.find(({ id }) => id === pluginId)
    if (offerPlan(listed?.pro ?? null)) return
    setDownloading(pluginId)
    await inspect(() => invoke<string>('download_plugin', { pluginId }))
    setDownloading(null)
  }

  return {
    inspection,
    downloading,
    installFile,
    installFolder,
    installListed,
    closeInspection: () => setInspection(null),
  }
}
