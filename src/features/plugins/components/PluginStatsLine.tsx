import { useTranslation } from 'react-i18next'
import { TbDownload, TbStarFilled } from 'react-icons/tb'
import { usePluginsStore } from '@/shared/stores/pluginsStore'

// A plugin's rating and number of installs. Empty until there's something to show.
export const PluginStatsLine = ({ pluginId }: { pluginId: string }) => {
  const { t, i18n } = useTranslation()
  const stats = usePluginsStore(state => state.stats[pluginId])
  if (!stats) return null
  const compact = new Intl.NumberFormat(i18n.language, { notation: 'compact' })

  return (
    <div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted tabular-nums'>
      {stats.rating !== null && (
        <span className='flex items-center gap-1'>
          <TbStarFilled className='text-[#ffc700]' fontSize={13} />
          <span className='font-semibold text-foreground'>{stats.rating.toFixed(1)}</span>
          {`(${compact.format(stats.ratings)})`}
        </span>
      )}
      {stats.installs > 0 && (
        <span className='flex items-center gap-1'>
          <TbDownload fontSize={14} />
          {t('dashboard.plugins.installs', {
            count: stats.installs,
            number: compact.format(stats.installs),
          })}
        </span>
      )}
    </div>
  )
}
