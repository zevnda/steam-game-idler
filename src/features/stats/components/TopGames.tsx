import type { HistoryDetail } from '../types'
import type { MetricStyle } from '../utils/metrics'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TbTrophyFilled } from 'react-icons/tb'
import { formatMetric, metricColors } from '../utils/metrics'
import { LockedPreview } from './LockedPreview'
import { cn } from '@heroui/react'
import Image from 'next/image'
import { GameThumbnail } from '@/shared/components/GameThumbnail'
import { useGamesListStore } from '@/shared/stores/gamesListStore'
import { heroImageUrl } from '@/shared/utils/heroImageUrl'

const SHOWN_GAMES = 5

const TopGameArt = ({ appId }: { appId: number }) => {
  const [step, setStep] = useState(0)
  if (step > 1) return null
  return (
    <Image
      fill
      alt=''
      className='object-cover transition-[scale] duration-500 group-hover:scale-105'
      src={heroImageUrl(appId, step === 1)}
      onError={() => setStep(current => current + 1)}
    />
  )
}

interface TopGamesProps {
  games: HistoryDetail['games']
  style: MetricStyle
  isLocked: boolean
}

// Well-known games, since these are only seen out of focus
const EXAMPLE = [413150, 620, 105600, 1145360, 367520].map((appId, index) => ({
  appId,
  value: 100 - index * 17,
}))

export const TopGames = ({ games, style, isLocked }: TopGamesProps) => {
  const { t, i18n } = useTranslation()
  const ownedGames = useGamesListStore(state => state.games)
  const metric = style.id
  const top = (
    isLocked
      ? EXAMPLE
      : games
          .map(({ appId, counts }) => ({ appId, value: counts[metric] ?? 0 }))
          .filter(({ value }) => value > 0)
          .sort((a, b) => b.value - a.value)
          .slice(0, SHOWN_GAMES)
  ).map(({ appId, value }) => ({
    appId,
    value,
    name: ownedGames.find(game => game.appId === appId)?.name ?? String(appId),
  }))
  const [first, ...others] = top

  const list = first && (
    <ol className='flex flex-col gap-3'>
      <li className='group relative flex h-40 items-end overflow-hidden rounded-2xl bg-surface-secondary p-4 text-white'>
        {/* Starts from the first picture again for a different game */}
        <TopGameArt key={first.appId} appId={first.appId} />
        <span
          aria-hidden
          className='absolute inset-0 bg-linear-to-t from-black/85 via-black/25 to-transparent'
        />
        <span className='stats-chip absolute top-3 left-3 flex size-9 items-center justify-center rounded-xl'>
          <TbTrophyFilled fontSize={18} />
        </span>
        <span className='relative flex w-full items-end gap-3'>
          <span className='min-w-0 flex-1 truncate text-xl font-extrabold' title={first.name}>
            {first.name}
          </span>
          <span className='text-3xl leading-none font-black'>
            {formatMetric(metric, first.value, i18n.language)}
          </span>
        </span>
      </li>
      {others.map(({ appId, name, value }, index) => (
        <li key={appId} className='flex items-center gap-3'>
          <span className='w-5 text-center text-lg font-black text-muted'>{index + 2}</span>
          <div className='w-20 shrink-0'>
            <GameThumbnail appId={appId} name={name} />
          </div>
          <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
            <div className='flex items-baseline gap-3 text-sm'>
              <span className='min-w-0 flex-1 truncate font-semibold' title={name}>
                {name}
              </span>
              <span className='font-extrabold tabular-nums'>
                {formatMetric(metric, value, i18n.language)}
              </span>
            </div>
            <span aria-hidden className='h-2 rounded-full bg-foreground/10'>
              <span
                className={cn('stats-meter block h-full rounded-full')}
                style={{ width: `${Math.max(3, (value / first.value) * 100)}%` }}
              />
            </span>
          </div>
        </li>
      ))}
    </ol>
  )

  return (
    <section
      className='stats-panel flex min-w-0 flex-1 flex-col gap-4 rounded-3xl p-5'
      style={metricColors(style)}
    >
      <h3 className='text-base font-extrabold'>{t('dashboard.stats.topGames')}</h3>
      {!first ? (
        <p className='text-sm text-muted'>{t('dashboard.achievements.emptyStats.title')}</p>
      ) : isLocked ? (
        <LockedPreview>{list}</LockedPreview>
      ) : (
        list
      )}
    </section>
  )
}
