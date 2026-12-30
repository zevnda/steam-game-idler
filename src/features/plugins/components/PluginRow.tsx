import type { ListedPlugin, Plugin } from '@/shared/stores/pluginsStore'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useIsPluginIncluded } from '../hooks/usePluginTier'
import { sourceLinks } from '../utils/sourceLinks'
import { OpenPluginButton } from './OpenPluginButton'
import { PluginIcon } from './PluginIcon'
import { PluginSettings } from './PluginSettings'
import { AlertDialog, Button, Chip, Dropdown, Modal, toast, Typography } from '@heroui/react'
import { useRouter } from 'next/router'
import { TierBadge } from '@/shared/components/TierBadge'
import { ToggleSwitch } from '@/shared/components/ToggleSwitch'
import {
  BugIcon,
  CodeIcon,
  DotsIcon,
  GithubIcon,
  InfoIcon,
  RefreshIcon,
  SettingsIcon,
  TrashIcon,
} from '@/shared/icons'
import {
  canOpenPlugin,
  hasPluginSettings,
  pluginHref,
  pluginInstanceFor,
} from '@/shared/stores/pluginsStore'
import { useProModalStore } from '@/shared/stores/proModalStore'
import { invoke } from '@/shared/utils/invoke'
import { openExternalLink } from '@/shared/utils/links'
import { navigateWithPageTransition } from '@/shared/utils/pageTransition'

interface PluginRowProps {
  // What it's dragged by.
  handle: ReactNode
  plugin: Plugin
  username: string | null
  update: ListedPlugin | undefined
  // Null for one that isn't in the approved list, such as a plugin being developed.
  onDetails: (() => void) | null
  onUpdate: () => void
  isUpdating: boolean
}

// One installed plugin. Its settings button opens the plugin's own Settings tab, or a dialog when it
// has no pages for that tab to be on.
export const PluginRow = ({
  handle,
  plugin,
  username,
  update,
  onDetails,
  onUpdate,
  isUpdating,
}: PluginRowProps) => {
  const { t } = useTranslation()
  const router = useRouter()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [removeOpen, setRemoveOpen] = useState(false)
  const { manifest } = plugin
  const { source, isGitHub, issues } = sourceLinks(manifest.source)
  const instance = pluginInstanceFor(plugin, username)
  // Kept with its settings after a plan ends, for when it's back.
  const isIncluded = useIsPluginIncluded(manifest.pro)
  const openProModalWithTier = useProModalStore(state => state.openWithTier)

  const run = async (command: string, args: object) => {
    try {
      await invoke(command, { pluginId: manifest.id, ...args })
    } catch (error) {
      toast.danger(t('dashboard.plugins.actionFailed', { error: String(error) }))
    }
  }

  // For someone making it: starts its script again without a file having to change.
  const restart = async () => {
    await run('set_plugin_enabled', { enabled: false })
    await run('set_plugin_enabled', { enabled: true })
  }

  const openSettings = () => {
    if (manifest.pages.length === 0 && !manifest.settingsPage) setSettingsOpen(true)
    else void navigateWithPageTransition(router, pluginHref(manifest.id, 'settings'))
  }

  const detail = plugin.revoked
    ? t('dashboard.plugins.unavailableReason')
    : !isIncluded
      ? t('common.status.paused')
      : plugin.folderProblem
        ? plugin.folderProblem
        : instance?.problem
          ? t('dashboard.plugins.stopped', { reason: instance.problem })
          : plugin.enabled && !instance
            ? t('dashboard.plugins.notRunning')
            : (instance?.status ?? manifest.description)

  return (
    <div className='flex items-center gap-4 rounded-2xl bg-surface p-4'>
      {handle}
      <PluginIcon icon={manifest.icon} iconUrl={plugin.iconUrl} size={44} />
      <div className='min-w-0 flex-1'>
        <div className='flex flex-wrap items-center gap-2'>
          <Typography title={manifest.originalName} type='body-sm' weight='semibold'>
            {manifest.name}
          </Typography>
          <Typography color='muted' type='body-xs'>
            {manifest.version}
          </Typography>
          {manifest.pro && <TierBadge tier={manifest.pro} />}
          {plugin.revoked && (
            <Chip color='danger' size='sm' variant='soft'>
              {t('dashboard.plugins.unavailable')}
            </Chip>
          )}
          {plugin.folder && (
            <Chip size='sm' variant='soft'>
              <span title={plugin.folder}>{t('dashboard.plugins.fromFolder')}</span>
            </Chip>
          )}
          {!plugin.signed && !plugin.folder && (
            <Chip color='warning' size='sm' variant='soft'>
              {t('dashboard.plugins.unsigned')}
            </Chip>
          )}
        </div>
        <Typography
          className={instance?.problem || plugin.folderProblem ? 'text-danger' : undefined}
          color='muted'
          type='body-xs'
        >
          {detail}
        </Typography>
      </div>
      {update && isIncluded && (
        <Button isPending={isUpdating} onPress={onUpdate}>
          {t('dashboard.plugins.updateTo', { version: update.version })}
        </Button>
      )}
      {canOpenPlugin(plugin, username) && <OpenPluginButton plugin={plugin} variant='secondary' />}
      {hasPluginSettings(plugin) && instance && (
        <Button
          isIconOnly
          aria-label={t('common.actions.settings')}
          variant='secondary'
          onPress={openSettings}
        >
          <SettingsIcon fontSize={18} />
        </Button>
      )}
      <Dropdown.Root>
        <Button isIconOnly aria-label={`More for ${manifest.name}`} variant='secondary'>
          <DotsIcon fontSize={18} />
        </Button>
        <Dropdown.Popover placement='bottom end'>
          <Dropdown.Menu aria-label={t('common.menu')}>
            {onDetails && (
              <Dropdown.Item id='details' textValue={t('common.tabs.details')} onAction={onDetails}>
                <InfoIcon fontSize={16} />
                {t('common.tabs.details')}
              </Dropdown.Item>
            )}
            {source && (
              <Dropdown.Item
                id='source'
                textValue={t('dashboard.plugins.viewSource')}
                onAction={() => openExternalLink(source)}
              >
                {isGitHub ? <GithubIcon fontSize={16} /> : <CodeIcon fontSize={16} />}
                {t('dashboard.plugins.viewSource')}
              </Dropdown.Item>
            )}
            {issues && (
              <Dropdown.Item
                id='issues'
                textValue={t('dashboard.plugins.reportProblem')}
                onAction={() => openExternalLink(issues)}
              >
                <BugIcon fontSize={16} />
                {t('dashboard.plugins.reportProblem')}
              </Dropdown.Item>
            )}
            {plugin.folder && plugin.enabled && (
              <Dropdown.Item
                id='restart'
                textValue={t('dashboard.plugins.restart')}
                onAction={() => void restart()}
              >
                <RefreshIcon fontSize={16} />
                {t('dashboard.plugins.restart')}
              </Dropdown.Item>
            )}
            <Dropdown.Item
              id='remove'
              textValue={t('legacyInstall.remove')}
              variant='danger'
              onAction={() => setRemoveOpen(true)}
            >
              <TrashIcon fontSize={16} />
              {t('legacyInstall.remove')}
            </Dropdown.Item>
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown.Root>
      {plugin.revoked ? (
        <Button variant='danger-soft' onPress={() => setRemoveOpen(true)}>
          {t('legacyInstall.remove')}
        </Button>
      ) : !isIncluded ? (
        <Button onPress={() => openProModalWithTier(manifest.pro)}>
          {t('dashboard.settings.subscription.status.upgrade')}
        </Button>
      ) : (
        <ToggleSwitch
          isSelected={plugin.enabled}
          onChange={enabled => run('set_plugin_enabled', { enabled })}
        />
      )}

      <Modal isOpen={settingsOpen && !!instance} onOpenChange={setSettingsOpen}>
        <Modal.Backdrop>
          <Modal.Container>
            <Modal.Dialog className='max-w-2xl'>
              <Modal.CloseTrigger />
              <Modal.Header>
                <div className='flex items-center gap-4'>
                  <PluginIcon icon={manifest.icon} iconUrl={plugin.iconUrl} size={44} />
                  <Modal.Heading>{manifest.name}</Modal.Heading>
                </div>
              </Modal.Header>
              <Modal.Body className='pt-4'>
                <PluginSettings account={instance?.account ?? null} plugin={plugin} />
              </Modal.Body>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      <AlertDialog isOpen={removeOpen} onOpenChange={setRemoveOpen}>
        <AlertDialog.Backdrop>
          <AlertDialog.Container>
            <AlertDialog.Dialog>
              <AlertDialog.Header>
                <AlertDialog.Heading>
                  {t('dashboard.plugins.remove.title', { name: manifest.name })}
                </AlertDialog.Heading>
              </AlertDialog.Header>
              <AlertDialog.Body>{t('dashboard.plugins.remove.description')}</AlertDialog.Body>
              <AlertDialog.Footer>
                <Button variant='secondary' onPress={() => setRemoveOpen(false)}>
                  {t('common.actions.cancel')}
                </Button>
                <Button
                  variant='danger'
                  onPress={() => void run('remove_plugin', { keepData: false })}
                >
                  {t('legacyInstall.remove')}
                </Button>
              </AlertDialog.Footer>
            </AlertDialog.Dialog>
          </AlertDialog.Container>
        </AlertDialog.Backdrop>
      </AlertDialog>
    </div>
  )
}
