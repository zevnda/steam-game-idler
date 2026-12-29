import { useTranslation } from 'react-i18next'
import { cn } from '@heroui/react'
import { DownloadIcon, StarEmptyIcon, StarIcon } from '@/shared/icons'
import { usePluginsStore } from '@/shared/stores/pluginsStore'

const NO_RATING = '–'

interface PluginStatsLineProps {
  pluginId: string
  className?: string
}

// A plugin's rating and number of installs. The server only gives a rating once enough people have rated
// it, and until then an empty star shows where it will be.
export const PluginStatsLine = ({ pluginId, className }: PluginStatsLineProps) => {
  const { t, i18n } = useTranslation()
  const stats = usePluginsStore(state => state.stats[pluginId])
  const compact = new Intl.NumberFormat(i18n.language, { notation: 'compact' })

  const installs =
    stats &&
    stats.installs > 0 &&
    t('dashboard.plugins.installs', {
      count: stats.installs,
      number: compact.format(stats.installs),
    })

  // Always one line. The installs are what gets cut off if it doesn't fit, such as in a longer language.
  return (
    <div
      className={cn(
        'flex min-w-0 items-center gap-3 text-xs whitespace-nowrap tabular-nums',
        className ?? 'text-muted',
      )}
    >
      {typeof stats?.rating === 'number' ? (
        <span className='flex items-center gap-1'>
          <StarIcon className='text-[#ffc700]' fontSize={13} />
          <span className='font-semibold text-foreground'>{stats.rating.toFixed(1)}</span>
          {`(${compact.format(stats.ratings)})`}
        </span>
      ) : (
        <span aria-label='No rating yet' className='flex items-center gap-1' role='img'>
          <StarEmptyIcon fontSize={13} />
          {NO_RATING}
        </span>
      )}
      {installs && (
        <span className='flex min-w-0 items-center gap-1' title={installs}>
          <DownloadIcon fontSize={14} />
          <span className='truncate'>{installs}</span>
        </span>
      )}
    </div>
  )
}
