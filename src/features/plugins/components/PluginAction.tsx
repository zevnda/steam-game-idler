import type { ListedPlugin, Plugin } from '@/shared/stores/pluginsStore'
import { useTranslation } from 'react-i18next'
import { Button } from '@heroui/react'
import { useRouter } from 'next/router'
import { CheckIcon } from '@/shared/icons'
import { pluginHref, pluginUpdateFor } from '@/shared/stores/pluginsStore'
import { navigateWithPageTransition } from '@/shared/utils/pageTransition'

interface PluginActionProps {
  listed: ListedPlugin
  installed: Plugin | undefined
  isDownloading: boolean
  onInstall: () => void
}

// What there is to do with a plugin from the list: install it, update it or open it.
export const PluginAction = ({
  listed,
  installed,
  isDownloading,
  onInstall,
}: PluginActionProps) => {
  const { t } = useTranslation()
  const router = useRouter()

  if (!installed && !listed.supported) {
    return (
      <span className='flex h-9 items-center text-sm text-muted'>
        {t('dashboard.plugins.needsVersion', { version: listed.minAppVersion })}
      </span>
    )
  }
  if (!installed || pluginUpdateFor(installed, [listed])) {
    return (
      <Button isPending={isDownloading} onPress={onInstall}>
        {installed
          ? t('dashboard.plugins.updateTo', { version: listed.version })
          : t('dashboard.plugins.add')}
      </Button>
    )
  }
  // It only has a page to open while it's running for the account being viewed.
  if (installed.manifest.pages.length > 0 && installed.instances.length > 0) {
    return (
      <Button
        variant='secondary'
        onPress={() => navigateWithPageTransition(router, pluginHref(listed.id))}
      >
        {t('notifications.open')}
      </Button>
    )
  }
  return (
    <span className='flex h-9 items-center gap-2 text-sm text-muted'>
      <CheckIcon className='text-success' fontSize={18} />
      {t('dashboard.plugins.installed')}
    </span>
  )
}
