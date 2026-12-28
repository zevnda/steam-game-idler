import type { TranslationKey } from '@/i18n'
import type { ComponentType, CSSProperties } from 'react'
import type { HistoryCounts, Metric } from '../types'
import {
  BadgeIcon,
  CardFarmingIcon,
  ClockIcon,
  FreeGamesIcon,
  MedalIcon,
  TagIcon,
} from '@/shared/icons'

export const METRICS: {
  id: Metric
  labelKey: TranslationKey
  Icon: ComponentType<{ fontSize?: number; className?: string }>
  // Its own colour everywhere on the page, and the one it fades into. Checked to be easy to tell apart
  // next to each other, for colour blind users too.
  color: string
  colorTo: string
}[] = [
  {
    id: 'idleSecs',
    labelKey: 'dashboard.stats.hoursIdled',
    Icon: ClockIcon,
    color: '#3b8bea',
    colorTo: '#37d5f2',
  },
  {
    id: 'cards',
    labelKey: 'dashboard.inventoryManager.filter.cards',
    Icon: CardFarmingIcon,
    color: '#d9622b',
    colorTo: '#ffb64d',
  },
  {
    id: 'achievements',
    labelKey: 'dashboard.achievements.tabs.achievements',
    Icon: MedalIcon,
    color: '#9a63e8',
    colorTo: '#ef7be8',
  },
  {
    id: 'freeGames',
    labelKey: 'dashboard.sidebar.nav.freeGames',
    Icon: FreeGamesIcon,
    color: '#12a594',
    colorTo: '#7be88f',
  },
  {
    id: 'badges',
    labelKey: 'dashboard.inventoryManager.tabs.badges',
    Icon: BadgeIcon,
    color: '#c99200',
    colorTo: '#ffe066',
  },
  {
    id: 'itemsListed',
    labelKey: 'dashboard.stats.itemsListed',
    Icon: TagIcon,
    color: '#e0488b',
    colorTo: '#ff9a76',
  },
]

export const addCounts = (all: HistoryCounts[]) => {
  const total: Record<string, number> = {}
  for (const counts of all) {
    for (const [key, value] of Object.entries(counts)) total[key] = (total[key] ?? 0) + value
  }
  return total as HistoryCounts
}

export type MetricStyle = (typeof METRICS)[number]

// For the CSS in globals.css, and the Tailwind classes that use these two
export const metricColors = ({ color, colorTo }: Pick<MetricStyle, 'color' | 'colorTo'>) =>
  ({ '--metric': color, '--metric-to': colorTo }) as CSSProperties

// Idle time is shown in hours, everything else as it's counted.
export const formatMetric = (metric: Metric, value: number, language: string) => {
  const amount = metric === 'idleSecs' ? value / 3600 : value
  return new Intl.NumberFormat(language, {
    maximumFractionDigits: metric === 'idleSecs' && amount < 10 ? 1 : 0,
  }).format(amount)
}
