import { useTranslation } from 'react-i18next'
import { cn } from '@heroui/react'
import { AppTooltip } from '@/shared/components/AppTooltip'
import { VerifiedIcon } from '@/shared/icons'

interface OfficialBadgeProps {
  size?: number
  className?: string
}

// On plugins made by this project. Others don't get a badge of their own: everything in the list has
// been approved, so one would say nothing.
export const OfficialBadge = ({ size = 18, className }: OfficialBadgeProps) => {
  const { t } = useTranslation()
  return (
    <AppTooltip.Root delay={300}>
      <AppTooltip.Trigger
        aria-label={t('dashboard.plugins.official')}
        className={cn('inline-flex shrink-0 text-accent', className)}
      >
        {/* The tick is a hole in the icon, so what's behind it gives it its colour: the one that's readable on the theme's accent */}
        <VerifiedIcon
          className='sgi-still bg-[radial-gradient(circle,var(--accent-foreground)_45%,transparent_46%)]'
          fontSize={size}
        />
      </AppTooltip.Trigger>
      <AppTooltip.Content>{t('dashboard.plugins.official')}</AppTooltip.Content>
    </AppTooltip.Root>
  )
}
