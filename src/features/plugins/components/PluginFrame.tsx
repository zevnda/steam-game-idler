import type { Plugin } from '@/shared/stores/pluginsStore'
import type { PluginEventPayload } from '../hooks/usePluginsSync'
import { convertFileSrc } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PLUGIN_EVENT } from '../hooks/usePluginsSync'
import { loadAppFont } from '../utils/loadAppFont'
import { openAppPage } from '../utils/openAppPage'
import { useRouter } from 'next/router'
import { useActiveThemeStore } from '@/shared/stores/activeThemeStore'
import { invoke } from '@/shared/utils/invoke'
import { openTextMenu } from '@/shared/utils/openTextMenu'
import { FADE_MS, PLUGIN_FRAME_ATTR } from '@/shared/utils/pageTransition'

// The app's colours and font as a plugin's page gets them. Part of the plugin API: add names, never
// remove one.
const THEME_VARIABLES = [
  '--background',
  '--foreground',
  '--muted',
  '--surface',
  '--surface-hover',
  '--surface-secondary',
  '--surface-tertiary',
  '--overlay',
  '--default',
  '--default-hover',
  '--border',
  '--separator',
  '--field-background',
  '--accent',
  '--accent-foreground',
  '--success',
  '--warning',
  '--danger',
  '--font-sans',
]

function currentTheme() {
  const root = document.documentElement
  const style = getComputedStyle(root)
  return {
    scheme: root.dataset.theme === 'light' ? 'light' : 'dark',
    variables: Object.fromEntries(
      THEME_VARIABLES.map(name => [name, style.getPropertyValue(name).trim()]),
    ),
  }
}

// What a page can send (src-tauri/src/plugins/js/page.js). It comes from the plugin, so nothing in it
// is trusted: which plugin and account it acts for is decided here, never by the message.
type PageRequest =
  | { type: 'call'; id: number; method: string; params: unknown }
  | { type: 'ask'; id: number; name: string; data: unknown }
  | { type: 'open'; id: number; page: unknown; appId: unknown }
  | { type: 'menu'; x: number; y: number; selected: string; canPaste: boolean }
  | { type: 'shortcut'; key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }

// The only shortcuts a page can pass on, so a plugin can't press any others: search, sidebar,
// switching page, settings and zoom.
const SHORTCUT_KEYS = ['k', 'w', '[', ']', ',', '+', '-', '=', '0']

// Afterwards rather than with the rest, so a page never waits for it. Without it the page only falls
// back to the system's font.
const sendFont = async (port: MessagePort | null) => {
  try {
    port?.postMessage({ type: 'font', fonts: await loadAppFont() })
  } catch (error) {
    console.error('PluginFrame: failed to share the font:', error)
  }
}

// Opening a plugin puts the keyboard in its page, like any page of the app's own: otherwise typing goes
// nowhere until it's clicked, and it can't tell it's being looked at. Not while something else is
// being typed in, such as the search.
const giveFocus = (frame: HTMLIFrameElement | null) => {
  const { activeElement } = document
  const isTyping = activeElement?.matches('input, textarea, [contenteditable]')
  if (document.hasFocus() && !isTyping && !document.querySelector('[role=dialog]')) frame?.focus()
}

interface PluginFrameProps {
  plugin: Plugin
  account: string | null
  file: string
  // In a window of its own: what the plugin called it and passed to it. The page gets it as
  // `sgi.window`.
  window?: { id: string; data: unknown }
}

/**
 * Shows one of a plugin's pages and answers its calls.
 *
 * The sandbox is what keeps the page away from the app - see src-tauri/src/plugins/frame.rs before
 * changing it. The page has one way to talk to the app, a private channel made here, so messages from
 * any other frame can't be mistaken for it.
 */
export const PluginFrame = ({ plugin, account, file, window }: PluginFrameProps) => {
  const { t, i18n } = useTranslation()
  const router = useRouter()
  const frameRef = useRef<HTMLIFrameElement>(null)
  const portRef = useRef<MessagePort | null>(null)
  const [isLoaded, setIsLoaded] = useState(false)
  const themePreset = useActiveThemeStore(state => state.preset)
  const pluginId = plugin.manifest.id

  useEffect(() => {
    portRef.current?.postMessage({ type: 'theme', theme: currentTheme() })
    void sendFont(portRef.current)
  }, [themePreset])

  // A page gets it with everything else when it opens, and this when it changes after that.
  useEffect(() => {
    portRef.current?.postMessage({
      type: 'event',
      event: 'language-changed',
      data: i18n.language,
    })
  }, [i18n.language])

  useEffect(() => {
    const unlisten = listen<PluginEventPayload>(PLUGIN_EVENT, ({ payload }) => {
      if (payload.kind !== 'message' || payload.pluginId !== pluginId) return
      if (payload.account !== null && payload.account !== account) return
      portRef.current?.postMessage({ type: 'event', ...payload.data })
    })
    return () => {
      unlisten.then(fn => fn())
      portRef.current?.close()
      portRef.current = null
    }
  }, [pluginId, account])

  const answer = async (port: MessagePort, request: PageRequest) => {
    if (request.type === 'menu') {
      const frame = frameRef.current?.getBoundingClientRect()
      openTextMenu(t, {
        x: (frame?.left ?? 0) + Number(request.x),
        y: (frame?.top ?? 0) + Number(request.y),
        selectedText: String(request.selected),
        onPaste: request.canPaste ? text => port.postMessage({ type: 'paste', text }) : undefined,
      })
      return
    }
    if (request.type === 'shortcut') {
      const { ctrlKey, metaKey, shiftKey } = request
      const key = String(request.key)
      if (!SHORTCUT_KEYS.includes(key.toLowerCase())) return
      const press = { key, ctrlKey, metaKey, shiftKey, bubbles: true, cancelable: true }
      document.dispatchEvent(new KeyboardEvent('keydown', press))
      return
    }
    if (request.type === 'open') {
      try {
        // A small window has nowhere to show it.
        if (window) throw new Error("not_supported: a small window can't open SGI's pages")
        await openAppPage(router, request.page, request.appId)
        port.postMessage({ type: 'reply', id: request.id, ok: true, value: null })
      } catch (error) {
        const { message } = error as Error
        port.postMessage({ type: 'reply', id: request.id, ok: false, error: message })
      }
      return
    }
    try {
      const value =
        request.type === 'ask'
          ? await invoke('plugin_ask', {
              pluginId,
              account,
              name: String(request.name),
              data: request.data ?? null,
            })
          : await invoke('plugin_call', {
              pluginId,
              account,
              method: String(request.method),
              params: request.params ?? {},
            })
      port.postMessage({ type: 'reply', id: request.id, ok: true, value })
    } catch (error) {
      port.postMessage({ type: 'reply', id: request.id, ok: false, error: String(error) })
    }
  }

  const connect = async () => {
    const info = await invoke<object>('plugin_call', {
      pluginId,
      account,
      method: 'info',
      params: {},
    })
    const { port1, port2 } = new MessageChannel()
    portRef.current?.close()
    portRef.current = port1
    port1.onmessage = event => void answer(port1, event.data as PageRequest)
    frameRef.current?.contentWindow?.postMessage(
      {
        ...info,
        file,
        window: window ?? null,
        theme: currentTheme(),
        language: i18n.language,
      },
      // The frame has no origin of its own to name.
      '*',
      [port2],
    )
    void sendFont(port1)
  }

  return (
    <iframe
      ref={frameRef}
      {...{ [PLUGIN_FRAME_ATTR]: '' }}
      className='block size-full border-0'
      sandbox='allow-scripts allow-forms'
      // A frame is only see-through while it and the page inside agree on light or dark, and an empty
      // one counts as light. In a dark app it would flash white on every page until it had loaded.
      style={{
        colorScheme: 'light',
        opacity: isLoaded ? 1 : 0,
        transition: `opacity ${FADE_MS}ms ease`,
      }}
      src={`${convertFileSrc('', 'sgi-plugin')}${pluginId}/frame`}
      title={plugin.manifest.name}
      onLoad={() =>
        void connect()
          .catch(error => console.error('PluginFrame:', error))
          // Shown either way: a page that couldn't connect may still have something to say.
          .finally(() => {
            setIsLoaded(true)
            giveFocus(frameRef.current)
          })
      }
    />
  )
}
