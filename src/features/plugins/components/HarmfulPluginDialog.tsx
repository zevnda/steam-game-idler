import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PluginPermissions } from './PluginPermissions'
import { AlertDialog, Button, toast, Typography } from '@heroui/react'
import { usePluginsStore } from '@/shared/stores/pluginsStore'
import { invoke } from '@/shared/utils/invoke'

const SEEN_KEY = 'harmfulPluginsSeen'

function readSeen() {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

// Tells the user once about an installed plugin that turned out to be harmful, wherever they are in
// the app: what it could do matters even though it's already been stopped. Mounted in DashboardShell.
export const HarmfulPluginDialog = () => {
  const { t } = useTranslation()
  const [seen, setSeen] = useState(readSeen)
  const plugin = usePluginsStore(state =>
    state.plugins.find(
      ({ manifest, revoked }) => revoked?.malicious && !seen.includes(manifest.id),
    ),
  )
  if (!plugin) return null
  const { id, name } = plugin.manifest

  const close = () => {
    const next = [...seen, id]
    localStorage.setItem(SEEN_KEY, JSON.stringify(next))
    setSeen(next)
  }

  const remove = async () => {
    close()
    try {
      await invoke('remove_plugin', { pluginId: id, keepData: false })
    } catch (error) {
      toast.danger(t('dashboard.plugins.actionFailed', { error: String(error) }))
    }
  }

  return (
    <AlertDialog isOpen onOpenChange={open => !open && close()}>
      <AlertDialog.Backdrop>
        <AlertDialog.Container>
          <AlertDialog.Dialog className='max-w-lg'>
            <AlertDialog.Header>
              <AlertDialog.Heading>
                {t('dashboard.plugins.harmful.title', { name })}
              </AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className='flex flex-col gap-4'>
              {plugin.permissions.length > 0 ? (
                <>
                  <Typography type='body-sm'>
                    {t('dashboard.plugins.harmful.description')}
                  </Typography>
                  <PluginPermissions permissions={plugin.permissions} />
                </>
              ) : (
                <Typography type='body-sm'>{t('dashboard.plugins.unavailableReason')}</Typography>
              )}
              {plugin.permissions.some(({ permission }) => permission.startsWith('steam')) && (
                <Typography type='body-sm'>{t('dashboard.plugins.harmful.advice')}</Typography>
              )}
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button variant='secondary' onPress={close}>
                {t('common.actions.close')}
              </Button>
              <Button variant='danger' onPress={remove}>
                {t('legacyInstall.remove')}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  )
}
