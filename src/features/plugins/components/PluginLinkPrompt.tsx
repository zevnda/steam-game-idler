import type { PluginEventPayload } from '../hooks/usePluginsSync'
import { listen } from '@tauri-apps/api/event'
import { getAllWindows, getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PLUGIN_EVENT } from '../hooks/usePluginsSync'
import { AlertDialog, Button, Typography } from '@heroui/react'
import { usePluginsStore } from '@/shared/stores/pluginsStore'
import { openExternalLink } from '@/shared/utils/links'

// The question goes to every window, and only the one being used should ask it. The main window takes
// it when none is, since a plugin can also ask from the background.
const isForThisWindow = async () => {
  const current = getCurrentWindow()
  if (current.label !== 'main') return current.isFocused()
  const others = (await getAllWindows()).filter(({ label }) => label !== current.label)
  const focused = await Promise.all(others.map(other => other.isFocused()))
  return !focused.includes(true)
}

// Asks before a plugin opens a site it has no permission for - see `open_link` in
// src-tauri/src/plugins/api.rs. The whole address is shown, because what's in it is the point: a
// plugin could use one to send something out. Only one is asked about at a time, so a plugin can't
// bury the screen in them.
export const PluginLinkPrompt = () => {
  const { t } = useTranslation()
  const [request, setRequest] = useState<{ pluginId: string; url: string } | null>(null)
  const name = usePluginsStore(
    state => state.plugins.find(plugin => plugin.manifest.id === request?.pluginId)?.manifest.name,
  )

  useEffect(() => {
    const unlisten = listen<PluginEventPayload>(PLUGIN_EVENT, async ({ payload }) => {
      if (payload.kind !== 'openLink' || !(await isForThisWindow())) return
      const { pluginId, data } = payload
      setRequest(current => current ?? { pluginId, url: data.url })
    })
    return () => {
      unlisten.then(fn => fn())
    }
  }, [])

  return (
    <AlertDialog isOpen={request !== null} onOpenChange={open => !open && setRequest(null)}>
      <AlertDialog.Backdrop>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Heading>
                {t('dashboard.plugins.openLink.title', { name: name ?? request?.pluginId })}
              </AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <Typography className='max-h-40 overflow-y-auto break-all' type='body-sm'>
                {request?.url}
              </Typography>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button variant='secondary' onPress={() => setRequest(null)}>
                {t('common.actions.cancel')}
              </Button>
              <Button
                onPress={() => {
                  if (request) openExternalLink(request.url)
                  setRequest(null)
                }}
              >
                {t('dashboard.plugins.openLink.open')}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  )
}
