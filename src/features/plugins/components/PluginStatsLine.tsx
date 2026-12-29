import { useTranslation } from 'react-i18next'
import { DownloadIcon, StarEmptyIcon, StarIcon } from '@/shared/icons'
import { usePluginsStore } from '@/shared/stores/pluginsStore'

const NO_RATING = '–'

// A plugin's rating and number of installs. The server only gives a rating once enough people have rated
// it, and until then an empty star shows where it will be.
export const PluginStatsLine = ({ pluginId }: { pluginId: string }) => {
  const { t, i18n } = useTranslation()
  const stats = usePluginsStore(state => state.stats[pluginId])
  const compact = new Intl.NumberFormat(i18n.language, { notation: 'compact' })

  return (
    <div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted tabular-nums'>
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
      {stats && stats.installs > 0 && (
        <span className='flex items-center gap-1'>
          <DownloadIcon fontSize={14} />
          {t('dashboard.plugins.installs', {
            count: stats.installs,
            number: compact.format(stats.installs),
          })}
        </span>
      )}
    </div>
  )
}
