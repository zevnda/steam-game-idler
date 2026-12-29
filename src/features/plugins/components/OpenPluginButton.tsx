import type { Plugin } from '@/shared/stores/pluginsStore'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@heroui/react'
import { useRouter } from 'next/router'
import { pluginHref, usePluginsStore } from '@/shared/stores/pluginsStore'
import { navigateWithPageTransition } from '@/shared/utils/pageTransition'

interface OpenPluginButtonProps {
  plugin: Plugin
  variant?: ComponentProps<typeof Button>['variant']
}

// Goes to the plugin's own page, the one that was open last, like its item in the sidebar. Only for a
// plugin that `canOpenPlugin`.
export const OpenPluginButton = ({ plugin, variant }: OpenPluginButtonProps) => {
  const { t } = useTranslation()
  const router = useRouter()
  const { id } = plugin.manifest
  const lastPage = usePluginsStore(state => state.lastPages[id])
  return (
    <Button
      variant={variant}
      onPress={() => navigateWithPageTransition(router, pluginHref(id, lastPage))}
    >
      {t('notifications.open')}
    </Button>
  )
}
