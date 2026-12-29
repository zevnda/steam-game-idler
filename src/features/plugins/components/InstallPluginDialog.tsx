import type { PluginManifest, PluginPermission } from '@/shared/stores/pluginsStore'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { countInstall } from '../utils/pluginStats'
import { PluginChanges } from './PluginChanges'
import { PluginIcon } from './PluginIcon'
import { PluginPermissions } from './PluginPermissions'
import { AlertDialog, Button, Checkbox, toast, Typography } from '@heroui/react'
import { usePluginsStore } from '@/shared/stores/pluginsStore'
import { logFrontendInfo } from '@/shared/utils/frontendLogging'
import { invoke } from '@/shared/utils/invoke'

// Mirrors `Inspection` in src-tauri/src/plugins/host.rs, plus the file it came from.
export interface PluginInspection {
  path: string
  manifest: PluginManifest
  iconUrl: string
  signed: boolean
  installedVersion: string | null
  permissions: PluginPermission[]
}

interface InstallPluginDialogProps {
  inspection: PluginInspection
  onClose: () => void
}

// What a plugin will be able to do, before it's installed. An update only lists what's new, since
// the rest was already accepted.
export const InstallPluginDialog = ({ inspection, onClose }: InstallPluginDialogProps) => {
  const { t } = useTranslation()
  const [isInstalling, setIsInstalling] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const { manifest, installedVersion } = inspection
  const isUpdate = installedVersion !== null
  const listed = usePluginsStore(state => state.list?.find(({ id }) => id === manifest.id))
  const changes = isUpdate && listed?.version === manifest.version ? listed.changes : null
  const shown = isUpdate
    ? inspection.permissions.filter(permission => permission.new)
    : inspection.permissions
  const needsConfirming = shown.some(permission => permission.risk === 'dangerous')

  const install = async () => {
    setIsInstalling(true)
    try {
      await invoke('install_plugin', {
        path: inspection.path,
        accepted: inspection.permissions.map(({ permission }) => permission),
      })
      logFrontendInfo('InstallPluginDialog', 'installed a plugin', {
        id: manifest.id,
        version: manifest.version,
      })
      if (!isUpdate && inspection.signed && listed) void countInstall(manifest.id)
      onClose()
    } catch (error) {
      toast.danger(t('dashboard.plugins.failed', { error: String(error) }))
      setIsInstalling(false)
    }
  }

  return (
    <AlertDialog isOpen onOpenChange={open => !open && !isInstalling && onClose()}>
      <AlertDialog.Backdrop>
        <AlertDialog.Container>
          <AlertDialog.Dialog className='max-w-lg'>
            <AlertDialog.Header>
              <div className='flex items-center gap-4'>
                <PluginIcon icon={manifest.icon} iconUrl={inspection.iconUrl} size={50} />
                <div className='min-w-0'>
                  <AlertDialog.Heading>
                    {t(
                      isUpdate
                        ? 'dashboard.plugins.install.updateTitle'
                        : 'dashboard.plugins.install.title',
                      { name: manifest.name },
                    )}
                  </AlertDialog.Heading>
                  <Typography color='muted' type='body-xs'>
                    {t('dashboard.plugins.version', {
                      version: manifest.version,
                      author: manifest.author,
                    })}
                  </Typography>
                </div>
              </div>
            </AlertDialog.Header>
            <AlertDialog.Body className='flex flex-col gap-4'>
              {changes ? (
                <>
                  <Typography type='body-sm' weight='semibold'>
                    {t('menu.changelog')}
                  </Typography>
                  <div className='max-h-60 overflow-y-auto rounded-2xl bg-surface px-4 py-3.5'>
                    <PluginChanges text={changes} />
                  </div>
                </>
              ) : (
                <Typography type='body-sm'>{manifest.description}</Typography>
              )}
              {shown.length > 0 ? (
                <>
                  <Typography type='body-sm' weight='semibold'>
                    {t(
                      isUpdate
                        ? 'dashboard.plugins.install.newPermissions'
                        : 'dashboard.plugins.install.permissions',
                    )}
                  </Typography>
                  <PluginPermissions permissions={shown} />
                </>
              ) : (
                <Typography color='muted' type='body-sm'>
                  {t(
                    isUpdate ? 'dashboard.plugins.install.noNew' : 'dashboard.plugins.install.none',
                  )}
                </Typography>
              )}
              <Typography color='muted' type='body-xs'>
                {t(
                  inspection.signed
                    ? 'dashboard.plugins.install.reviewed'
                    : 'dashboard.plugins.install.unsignedWarning',
                )}{' '}
                {t('dashboard.plugins.install.disclaimer')}
              </Typography>
              {needsConfirming && (
                <Checkbox isSelected={confirmed} onChange={setConfirmed}>
                  <Checkbox.Content>
                    <Checkbox.Control>
                      <Checkbox.Indicator />
                    </Checkbox.Control>
                    <span className='text-sm'>
                      {t('dashboard.plugins.install.confirmDangerous')}
                    </span>
                  </Checkbox.Content>
                </Checkbox>
              )}
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button isDisabled={isInstalling} variant='secondary' onPress={onClose}>
                {t('common.actions.cancel')}
              </Button>
              <Button
                isDisabled={needsConfirming && !confirmed}
                isPending={isInstalling}
                onPress={install}
              >
                {t(
                  isUpdate
                    ? 'dashboard.plugins.install.allowUpdate'
                    : 'dashboard.plugins.install.allow',
                )}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  )
}
