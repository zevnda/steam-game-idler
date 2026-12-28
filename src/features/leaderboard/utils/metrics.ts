import type { TranslationKey } from '@/i18n'
import type { ComponentType } from 'react'
import type { BoardMetric } from '../types'
import { METRICS } from '@/features/stats/utils/metrics'
import { FlameIcon, GemIcon, PackIcon } from '@/shared/icons'

export interface BoardStyle {
  id: BoardMetric
  // As in the server's totals. There are none for the streak.
  totalKey: string | null
  labelKey: TranslationKey
  Icon: ComponentType<{ fontSize?: number; className?: string }>
  color: string
  colorTo: string
}

// The ones that are on both pages look the same on both
const shared = (id: (typeof METRICS)[number]['id']) => {
  const { labelKey, Icon, color, colorTo } = METRICS.find(metric => metric.id === id) ?? METRICS[0]
  return { labelKey, Icon, color, colorTo }
}

export const BOARD_STYLES: BoardStyle[] = [
  { id: 'minutes', totalKey: 'minutes', ...shared('idleSecs') },
  { id: 'cards', totalKey: 'cards', ...shared('cards') },
  { id: 'achievements', totalKey: 'achievements', ...shared('achievements') },
  { id: 'freeGames', totalKey: 'free_games', ...shared('freeGames') },
  { id: 'badges', totalKey: 'badges', ...shared('badges') },
  {
    id: 'packs',
    totalKey: 'packs',
    labelKey: 'dashboard.inventoryManager.filter.boosters',
    Icon: PackIcon,
    color: '#e0488b',
    colorTo: '#ff9a76',
  },
  {
    id: 'gems',
    totalKey: 'gems',
    labelKey: 'dashboard.inventoryManager.tabs.gems',
    Icon: GemIcon,
    color: '#2f8fb8',
    colorTo: '#8ff0ff',
  },
  {
    id: 'streak',
    totalKey: null,
    labelKey: 'dashboard.leaderboard.streak',
    Icon: FlameIcon,
    color: '#e2491f',
    colorTo: '#ffd23f',
  },
]

// Time is shown in hours, everything else as it's counted
export const formatScore = (metric: BoardMetric, value: number, language: string) =>
  new Intl.NumberFormat(language, {
    maximumFractionDigits: metric === 'minutes' && value < 600 ? 1 : 0,
  }).format(metric === 'minutes' ? value / 60 : value)
