import type { HistoryCounts, Metric, Period } from '../types'
import type { MetricStyle } from '../utils/metrics'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatMetric, metricColors, METRICS } from '../utils/metrics'
import { LockedPreview } from './LockedPreview'
import { formatChange } from './StatTiles'
import { cn } from '@heroui/react'
import { AppTooltip } from '@/shared/components/AppTooltip'

interface StatsChartProps {
  period: Period
  style: MetricStyle
  // One per day of a month, or per month of a year
  buckets: HistoryCounts[]
  total: number
  previous: number
  onMonthPress: (month: number) => void
  onMetricChange: (metric: Metric) => void
  // Without Gamer there are no days, so a month's chart is only an example
  isLocked: boolean
}

const HEIGHT_PX = 210

const EXAMPLE = [34, 52, 41, 68, 57, 80, 62, 46, 73, 92, 70]

// The next round number up that can be halved: 1, 2, 4, 6, 8, 10, 20, 40...
const niceMax = (value: number) => {
  if (value <= 1) return 1
  const power = 10 ** Math.floor(Math.log10(value))
  return power * ([1, 2, 4, 6, 8].find(step => step * power >= value) ?? 10)
}

// The page's centrepiece: the selected number, and how it came together. A single series in its own
// colour, so there's no legend. The best bar stands out.
export const StatsChart = ({
  period: { year, month },
  style,
  buckets,
  total,
  previous,
  onMonthPress,
  onMetricChange,
  isLocked,
}: StatsChartProps) => {
  const { t, i18n } = useTranslation()
  const [hovered, setHovered] = useState<number | null>(null)
  const { id: metric, labelKey, Icon } = style

  const unit = metric === 'idleSecs' ? 3600 : 1
  const shown = isLocked
    ? buckets.map(
        (_, index) => ({ [metric]: EXAMPLE[index % EXAMPLE.length] * unit }) as HistoryCounts,
      )
    : buckets
  const bars = shown.map((counts, index) => {
    const date = month === null ? new Date(year, index, 1) : new Date(year, month - 1, index + 1)
    return {
      number: index + 1,
      value: counts[metric] ?? 0,
      name: date.toLocaleDateString(
        i18n.language,
        month === null ? { month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' },
      ),
      tick:
        month === null
          ? date.toLocaleDateString(i18n.language, { month: 'short' })
          : index === 0 || index % 5 === 4
            ? String(index + 1)
            : '',
    }
  })
  const most = Math.max(...bars.map(bar => bar.value))
  const max = niceMax(most / unit) * unit
  // Counts can't be halves
  const lines = max / unit >= 2 || metric === 'idleSecs' ? [1, 0.5, 0] : [1, 0]
  const change = formatChange(total, previous, i18n.language)

  const graph = (
    <div className='relative flex gap-3'>
      <div className='relative w-9 shrink-0 text-right text-xs text-foreground/60 tabular-nums'>
        {lines.map(line => (
          <span
            key={line}
            className='absolute right-0 -translate-y-1/2'
            style={{ top: (1 - line) * HEIGHT_PX }}
          >
            {formatMetric(metric, max * line, i18n.language)}
          </span>
        ))}
      </div>
      <div className='min-w-0 flex-1'>
        <div className='relative' style={{ height: HEIGHT_PX }}>
          {lines.map(line => (
            <div
              key={line}
              aria-hidden
              className='absolute inset-x-0 border-t border-foreground/10'
              style={{ top: (1 - line) * HEIGHT_PX }}
            />
          ))}
          {/* The key plays the bars' entrance again for each new chart */}
          <ul
            key={`${metric}-${year}-${month}`}
            className='absolute inset-0 flex'
            onMouseLeave={() => setHovered(null)}
          >
            {bars.map((bar, index) => {
              const label = `${bar.name}: ${formatMetric(metric, bar.value, i18n.language)}`
              return (
                // The whole column reacts, not just the bar, so small values are easy to point at
                <li
                  key={bar.number}
                  className='relative flex h-full flex-1 items-end justify-center px-px'
                  onMouseEnter={() => setHovered(index)}
                >
                  {month === null ? (
                    <button
                      aria-label={label}
                      className='absolute inset-0 cursor-pointer rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-focus'
                      type='button'
                      onBlur={() => setHovered(null)}
                      onClick={() => onMonthPress(bar.number)}
                      onFocus={() => setHovered(index)}
                    />
                  ) : (
                    <span className='sr-only'>{label}</span>
                  )}
                  <span
                    aria-hidden
                    className={cn(
                      'stats-bar pointer-events-none w-full max-w-7 rounded-t-md transition-opacity duration-200',
                      bar.value > 0 && bar.value === most && 'stats-bar--best',
                      hovered !== null && hovered !== index && 'opacity-45',
                    )}
                    style={{
                      height: bar.value > 0 ? Math.max(3, (bar.value / max) * HEIGHT_PX) : 0,
                      animationDelay: `${index * 14}ms`,
                    }}
                  />
                  {hovered === index && (
                    <span
                      aria-hidden
                      className={cn(
                        'pointer-events-none absolute z-10 rounded-lg border border-border bg-overlay px-2.5 py-1.5 text-xs whitespace-nowrap shadow-lg',
                        // Kept inside the chart at both ends
                        index < bars.length / 4 && 'left-0',
                        index >= bars.length / 4 &&
                          index < (bars.length * 3) / 4 &&
                          'left-1/2 -translate-x-1/2',
                        index >= (bars.length * 3) / 4 && 'right-0',
                      )}
                      style={{
                        bottom: Math.min((bar.value / max) * HEIGHT_PX + 8, HEIGHT_PX - 36),
                      }}
                    >
                      <span className='text-muted'>{bar.name}</span>{' '}
                      <span className='font-semibold tabular-nums'>
                        {formatMetric(metric, bar.value, i18n.language)}
                      </span>
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
        <div aria-hidden className='mt-2 flex text-xs text-foreground/60 tabular-nums'>
          {bars.map(bar => (
            <span key={bar.number} className='flex w-0 flex-1 justify-center whitespace-nowrap'>
              {bar.tick}
            </span>
          ))}
        </div>
      </div>
    </div>
  )

  return (
    <section
      className='stats-hero relative flex min-w-0 flex-1 flex-col gap-5 overflow-hidden rounded-3xl p-6'
      style={metricColors(style)}
    >
      <div aria-hidden className='page-banner-grid absolute inset-0' />
      <div className='relative flex items-center gap-4'>
        <span className='stats-chip stats-chip--glow flex size-14 shrink-0 items-center justify-center rounded-2xl text-white'>
          <Icon fontSize={30} />
        </span>
        <div className='flex min-w-0 flex-col'>
          <h3 className='text-sm font-semibold text-foreground/75'>{t(labelKey)}</h3>
          <div className='flex flex-wrap items-center gap-x-3'>
            <span className='stats-number text-5xl leading-tight font-black tracking-tight'>
              {formatMetric(metric, total, i18n.language)}
            </span>
            {change && (
              <span className='rounded-full bg-foreground/10 px-2.5 py-1 text-xs font-bold tabular-nums'>
                {change}
              </span>
            )}
          </div>
        </div>
        {/* The cards above do the same, but this is where someone looking at the chart looks */}
        <div className='ml-auto flex flex-wrap justify-end gap-1 self-start rounded-2xl bg-foreground/5 p-1'>
          {METRICS.map(option => (
            <AppTooltip.Root key={option.id} delay={300}>
              <AppTooltip.Trigger>
                <button
                  aria-label={t(option.labelKey)}
                  aria-pressed={option.id === metric}
                  className={cn(
                    'flex size-8 cursor-pointer items-center justify-center rounded-xl outline-none transition-colors focus-visible:ring-2 focus-visible:ring-focus',
                    option.id === metric
                      ? 'stats-chip text-white'
                      : 'text-foreground/60 hover:bg-foreground/10 hover:text-foreground',
                  )}
                  type='button'
                  onClick={() => onMetricChange(option.id)}
                >
                  <option.Icon fontSize={17} />
                </button>
              </AppTooltip.Trigger>
              <AppTooltip.Content>{t(option.labelKey)}</AppTooltip.Content>
            </AppTooltip.Root>
          ))}
        </div>
      </div>

      {isLocked ? <LockedPreview>{graph}</LockedPreview> : graph}
    </section>
  )
}
