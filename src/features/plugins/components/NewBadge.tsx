import { useTranslation } from 'react-i18next'
import { cn } from '@heroui/react'

// On the sidebar's Plugins item and on a plugin's card, for ones added since the user last looked.
export const NewBadge = ({ className }: { className?: string }) => {
  const { t } = useTranslation()
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground',
        className,
      )}
    >
      {t('dashboard.plugins.new')}
    </span>
  )
}
