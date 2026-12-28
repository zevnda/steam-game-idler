import { useTranslation } from 'react-i18next'
import { TbRosetteDiscountCheckFilled } from 'react-icons/tb'
import { cn } from '@heroui/react'

// On plugins made by this project. Others don't get a badge of their own: everything in the list has
// been approved, so one would say nothing.
export const OfficialBadge = ({ className }: { className?: string }) => {
  const { t } = useTranslation()
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full bg-accent/15 py-0.5 pr-2 pl-1 text-[11px] font-semibold text-accent',
        className,
      )}
    >
      <TbRosetteDiscountCheckFilled fontSize={14} />
      {t('dashboard.plugins.official')}
    </span>
  )
}
