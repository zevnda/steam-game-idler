import type { Board } from '../types'
import { useTranslation } from 'react-i18next'
import { BOARD_STYLES, formatScore } from '../utils/metrics'
import { formatBoardMonth } from '../utils/time'
import { CountUp } from './PlayerParts'
import { cn } from '@heroui/react'
import { metricColors } from '@/features/stats/utils/metrics'
import { UsersIcon } from '@/shared/icons'

interface EveryonePanelProps {
  board: Board
  // There's no list next to it yet, so it takes the whole width
  isAlone: boolean
}

// What everyone on the leaderboard did together. The website shows the all-time ones.
export const EveryonePanel = ({ board, isAlone }: EveryonePanelProps) => {
  const { t, i18n } = useTranslation()
  const totals = BOARD_STYLES.flatMap(style => {
    const total = style.totalKey ? (board.totals[style.totalKey] ?? 0) : 0
    return total > 0 ? [{ style, total }] : []
  })
  if (totals.length === 0) return null

  return (
    <section className='recap-night w-full overflow-hidden rounded-3xl p-5 text-white'>
      <h3 className='flex items-center gap-2 text-base font-extrabold'>
        <UsersIcon fontSize={19} />
        {t('dashboard.leaderboard.everyone')}
      </h3>
      <p className='mt-0.5 text-xs font-medium text-white/70 first-letter:uppercase'>
        {board.period === 'all'
          ? t('dashboard.leaderboard.allTime')
          : formatBoardMonth(board, i18n.language)}
      </p>
      <ul className={cn('mt-4 flex gap-3', isAlone ? 'flex-wrap gap-x-10' : 'flex-col')}>
        {totals.map(({ style, total }) => (
          <li key={style.id} className='flex items-center gap-3' style={metricColors(style)}>
            <span className='stats-chip flex size-10 shrink-0 items-center justify-center rounded-xl'>
              <style.Icon fontSize={20} />
            </span>
            <span className='flex min-w-0 flex-col'>
              <CountUp
                className='text-xl leading-tight font-black'
                format={value => formatScore(style.id, value, i18n.language)}
                to={total}
              />
              <span className='truncate text-xs text-white/75'>{t(style.labelKey)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
