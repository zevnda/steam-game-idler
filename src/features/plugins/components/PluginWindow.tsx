import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePluginsSync } from '../hooks/usePluginsSync'
import { PluginFrame } from './PluginFrame'
import { PluginIcon } from './PluginIcon'
import { PluginLinkPrompt } from './PluginLinkPrompt'
import { Button, cn } from '@heroui/react'
import { ContextMenu } from '@/shared/components/ContextMenu'
import { LinuxResizeHandles } from '@/shared/components/LinuxResizeHandles'
import { useContextMenu } from '@/shared/hooks/useContextMenu'
import { usePlatform } from '@/shared/hooks/usePlatform'
import { useZoomControls } from '@/shared/hooks/useZoomControls'
import { PinIcon, PinnedIcon, WindowCloseIcon, WindowMinimizeIcon } from '@/shared/icons'
import { usePlatformStore } from '@/shared/stores/platformStore'
import { pluginInstanceFor, usePluginsStore } from '@/shared/stores/pluginsStore'
import { applyThemePreset, THEME_STORAGE_KEY } from '@/shared/theme/applyTheme'
import { invoke } from '@/shared/utils/invoke'

// Mirrors PluginWindow in src-tauri/src/plugins/windows.rs.
interface PluginWindowInfo {
  pluginId: string
  account: string | null
  id: string
  page: string
  title: string
  data: unknown
}

// Where i18next's language detector keeps the choice (src/i18n/index.ts).
const LANGUAGE_STORAGE_KEY = 'i18nextLng'

// The main window checks which theme may be used and saves the answer, so this only follows it, and the
// language too. The theme it starts with is applied before the page draws (themeInitScript.ts).
const useMainWindowLook = () => {
  const { i18n } = useTranslation()
  useEffect(() => {
    applyThemePreset(localStorage.getItem(THEME_STORAGE_KEY) ?? 'default')
    const follow = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY) applyThemePreset(event.newValue ?? 'default')
      if (event.key === LANGUAGE_STORAGE_KEY && event.newValue) {
        void i18n.changeLanguage(event.newValue)
      }
    }
    window.addEventListener('storage', follow)
    return () => window.removeEventListener('storage', follow)
  }, [i18n])
}

// One page of a plugin in a small window of its own, under a slim bar the app draws. Nothing else of
// the app runs here: see `App` in _app.tsx.
export const PluginWindow = () => {
  const [info, setInfo] = useState<PluginWindowInfo | null>(null)
  const [isPinned, setIsPinned] = useState(false)
  usePluginsSync({ checksForUpdates: false })
  usePlatform()
  useZoomControls()
  useContextMenu()
  useMainWindowLook()

  // It has the system's own title bar there.
  const isMac = usePlatformStore(state => state.currentOs) === 'macos'
  const isLoaded = usePluginsStore(state => state.loaded)
  const plugin = usePluginsStore(state =>
    state.plugins.find(({ manifest }) => manifest.id === info?.pluginId),
  )
  const file = plugin?.manifest.pages.find(page => page.id === info?.page)?.file
  const isRunning = Boolean(plugin && file && pluginInstanceFor(plugin, info?.account ?? null))

  useEffect(() => {
    invoke<PluginWindowInfo | null>('get_plugin_window')
      .then(setInfo)
      .catch(error => console.error('Error in (get_plugin_window):', error))
      .finally(() => void invoke('plugin_window_ready'))
  }, [])

  // Turned off, removed, or its account signed out.
  useEffect(() => {
    if (info && isLoaded && !isRunning) void getCurrentWindow().close()
  }, [info, isLoaded, isRunning])

  const togglePin = async () => {
    await getCurrentWindow().setAlwaysOnTop(!isPinned)
    setIsPinned(!isPinned)
  }

  return (
    <div className='flex h-screen w-screen flex-col overflow-hidden bg-background'>
      <ContextMenu />
      <LinuxResizeHandles />
      <PluginLinkPrompt />
      <header
        className='flex h-11 shrink-0 select-none items-center border-b border-border bg-(--app-chrome) pl-3'
        data-tauri-drag-region
      >
        {plugin && (
          <span className='pointer-events-none flex min-w-0 items-center gap-2.5'>
            <PluginIcon icon={plugin.manifest.icon} iconUrl={plugin.iconUrl} size={22} />
            <span className='truncate text-sm font-semibold'>{info?.title}</span>
          </span>
        )}
        <div className='ml-auto flex h-full shrink-0'>
          <Button
            isIconOnly
            aria-label='Keep on top'
            aria-pressed={isPinned}
            className={cn('h-full w-10 rounded-none', isPinned && 'text-accent')}
            variant='ghost'
            onPress={togglePin}
          >
            {isPinned ? <PinnedIcon fontSize={17} /> : <PinIcon fontSize={17} />}
          </Button>
          {!isMac && (
            <div className='window-buttons flex h-full'>
              <Button
                isIconOnly
                aria-label='Minimize'
                className='h-full w-10 rounded-none'
                variant='ghost'
                onPress={() => getCurrentWindow().minimize()}
              >
                <WindowMinimizeIcon fontSize={16} />
              </Button>
              <Button
                isIconOnly
                aria-label='Close'
                className='h-full w-10 rounded-none hover:bg-danger hover:text-danger-foreground'
                variant='ghost'
                onPress={() => getCurrentWindow().close()}
              >
                <WindowCloseIcon fontSize={16} />
              </Button>
            </div>
          )}
        </div>
      </header>
      <div className='min-h-0 flex-1'>
        {info && plugin && file && isRunning && (
          <PluginFrame
            key={plugin.revision}
            account={info.account}
            file={file}
            plugin={plugin}
            window={{ id: info.id, data: info.data }}
          />
        )}
      </div>
    </div>
  )
}
