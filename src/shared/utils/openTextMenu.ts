import type { TFunction } from 'i18next'
import { readText, writeText } from '@tauri-apps/plugin-clipboard-manager'
import { CopyIcon, PasteIcon } from '@/shared/icons'
import { useContextMenuStore } from '@/shared/stores/contextMenuStore'

interface TextMenu {
  x: number
  y: number
  selectedText: string
  // Left out when there's nowhere to paste.
  onPaste?: (text: string) => void
}

// The Copy/Paste menu for a right-click on anything that has no menu of its own. Shared by the app's
// own pages (useContextMenu.ts) and plugin pages (PluginFrame.tsx), whose clicks the app can't see.
export function openTextMenu(t: TFunction, { x, y, selectedText, onPaste }: TextMenu) {
  useContextMenuStore.getState().open(x, y, [
    {
      kind: 'item',
      id: 'copy',
      label: t('common.actions.copy'),
      icon: CopyIcon,
      isDisabled: !selectedText,
      onAction: () =>
        writeText(selectedText).catch(error => console.error('Error in (writeText):', error)),
    },
    {
      kind: 'item',
      id: 'paste',
      label: t('common.actions.paste'),
      icon: PasteIcon,
      isDisabled: !onPaste,
      onAction: async () => {
        try {
          const text = await readText()
          if (text) onPaste?.(text)
        } catch (error) {
          console.error('Error in (readText):', error)
        }
      },
    },
  ])
}
