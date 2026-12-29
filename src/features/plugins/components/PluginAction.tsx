import type { ListedPlugin, Plugin } from '@/shared/stores/pluginsStore'
import { useTranslation } from 'react-i18next'
import { usePluginUsername } from '../hooks/usePluginUsername'
import { OpenPluginButton } from './OpenPluginButton'
import { Button } from '@heroui/react'
import { CheckIcon } from '@/shared/icons'
import { canOpenPlugin, pluginUpdateFor } from '@/shared/stores/pluginsStore'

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
  const username = usePluginUsername()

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
  if (canOpenPlugin(installed, username)) {
    return <OpenPluginButton plugin={installed} variant='secondary' />
  }
  return (
    <span className='flex h-9 items-center gap-2 text-sm text-muted'>
      <CheckIcon className='text-success' fontSize={18} />
      {t('dashboard.plugins.installed')}
    </span>
  )
}
