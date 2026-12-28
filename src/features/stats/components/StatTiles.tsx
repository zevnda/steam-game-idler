import type { HistoryCounts, Metric } from '../types'
import { useTranslation } from 'react-i18next'
import { formatMetric, metricColors, METRICS } from '../utils/metrics'
import { cn } from '@heroui/react'

interface StatTilesProps {
  total: HistoryCounts
  previous: HistoryCounts
  // One per day or month of the period, in order. Empty if they aren't known.
  buckets: HistoryCounts[]
  metric: Metric
  onMetricChange: (metric: Metric) => void
}

export const formatChange = (value: number, before: number, language: string) =>
  before > 0
    ? new Intl.NumberFormat(language, {
        style: 'percent',
        signDisplay: 'exceptZero',
        maximumFractionDigits: 0,
      }).format(value / before - 1)
    : null

// One per thing that's counted, in its own colour, with a small chart and how it compares with the
// period before. The selected one is what the rest of the page shows.
export const StatTiles = ({ total, previous, buckets, metric, onMetricChange }: StatTilesProps) => {
  const { t, i18n } = useTranslation()

  return (
    <div className='grid shrink-0 grid-cols-2 gap-3 @2xl:grid-cols-3 @6xl:grid-cols-6'>
      {METRICS.map(style => {
        const { id, labelKey, Icon } = style
        const value = total[id] ?? 0
        const change = formatChange(value, previous[id] ?? 0, i18n.language)
        const most = Math.max(1, ...buckets.map(counts => counts[id] ?? 0))
        const isSelected = metric === id
        return (
          <button
            key={id}
            aria-pressed={isSelected}
            className={cn(
              'stats-tile group relative flex min-h-32 cursor-pointer flex-col overflow-hidden rounded-2xl p-4 text-left outline-none',
              'transition-[translate,box-shadow] duration-300 ease-out hover:-translate-y-1 focus-visible:ring-2 focus-visible:ring-focus',
              isSelected && 'stats-tile--selected',
            )}
            style={metricColors(style)}
            type='button'
            onClick={() => onMetricChange(id)}
          >
            <Icon
              className='pointer-events-none absolute -top-3 -right-4 rotate-12 text-(--metric-to) opacity-15 transition-[rotate,scale] duration-300 group-hover:scale-110 group-hover:rotate-6'
              fontSize={92}
            />
            <span className='text-sm font-semibold text-foreground/80'>{t(labelKey)}</span>
            <span className='mt-1 flex flex-wrap items-baseline gap-x-2'>
              <span className='text-3xl font-extrabold tracking-tight'>
                {formatMetric(id, value, i18n.language)}
              </span>
              {change && (
                <span className='text-xs font-semibold text-foreground/70 tabular-nums'>
                  {change}
                </span>
              )}
            </span>
            {/* The chart below has the numbers behind these */}
            <span aria-hidden className='mt-auto flex h-7 items-end gap-0.5 pt-2'>
              {buckets.map((counts, index) => (
                <span
                  // The buckets are fixed places in time, which is all that tells them apart
                  // eslint-disable-next-line react/no-array-index-key
                  key={index}
                  className='min-h-0.5 flex-1 rounded-t-xs bg-(--metric-to) opacity-70'
                  style={{ height: `${((counts[id] ?? 0) / most) * 100}%` }}
                />
              ))}
            </span>
          </button>
        )
      })}
    </div>
  )
}
