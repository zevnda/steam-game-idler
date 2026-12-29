import type { TranslationKey } from '@/i18n'
import { useTranslation } from 'react-i18next'
import { cn } from '@heroui/react'

const LABEL_KEYS = {
  new: 'dashboard.plugins.new',
  update: 'notifications.types.update',
} satisfies Record<string, TranslationKey>

interface PluginBadgeProps {
  kind: keyof typeof LABEL_KEYS
  className?: string
}

// On the sidebar's Plugins item and on a plugin's card. "New" is for ones added since the user last
// looked, "Update" for when one is waiting for them.
export const PluginBadge = ({ kind, className }: PluginBadgeProps) => {
  const { t } = useTranslation()
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground',
        className,
      )}
    >
      {t(LABEL_KEYS[kind])}
    </span>
  )
}
