import type { RankedPlayer } from '../types'
import { useTranslation } from 'react-i18next'
import { Moved, PlayerName, PlayerPicture, Streak, tierRing } from './PlayerParts'
import { Button, cn } from '@heroui/react'
import { TierBadge } from '@/shared/components/TierBadge'
import { TrophyIcon } from '@/shared/icons'

interface MyBarProps {
  // Null while they have nothing on this board
  me: RankedPlayer | null
  hasJoined: boolean
  canJoin: boolean
  // The score just above, null for first place
  next: { place: number; value: number } | null
  // Last month can't be changed any more
  isOver: boolean
  format: (value: number) => string
  // The user can see their own place in the list, or has scrolled past it
  isHidden: boolean
  onJoin: () => void
}

// The user's own place at the bottom of the board, or how to get one.
export const MyBar = ({
  me,
  hasJoined,
  canJoin,
  next,
  isOver,
  format,
  isHidden,
  onJoin,
}: MyBarProps) => {
  const { t } = useTranslation()

  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-background via-background/90 to-transparent px-6 pt-8 pr-[calc(1.5rem+var(--scrollbar-size))] pb-4',
        'transition-opacity duration-200 motion-reduce:transition-none',
        isHidden && 'opacity-0',
      )}
      inert={isHidden}
    >
      <div className='leaderboard-me pointer-events-auto flex min-h-16 items-center gap-4 rounded-2xl px-4 py-2.5'>
        {me ? (
          <>
            <span className='text-2xl font-black tabular-nums'>{`#${me.place}`}</span>
            <Moved by={me.moved} />
            <PlayerPicture className={tierRing(me)} player={me} size={44} />
            <span className='flex min-w-0 flex-1 flex-col'>
              <span className='flex items-center gap-2'>
                <PlayerName player={me} />
                {me.tier && <TierBadge tier={me.tier} />}
                <Streak days={me.streakNow} />
              </span>
              {!isOver && (
                <span className='truncate text-xs text-foreground/75'>
                  {next
                    ? t('dashboard.leaderboard.next', {
                        amount: format(next.value - me.value),
                        place: next.place,
                      })
                    : t('dashboard.leaderboard.first')}
                </span>
              )}
            </span>
            <span className='text-xl font-black tabular-nums'>{format(me.value)}</span>
          </>
        ) : (
          <>
            <span className='stats-chip flex size-11 shrink-0 items-center justify-center rounded-xl text-white'>
              <TrophyIcon fontSize={22} />
            </span>
            <span className='min-w-0 flex-1 text-sm font-semibold'>
              {t(
                hasJoined
                  ? 'dashboard.leaderboard.nothingYet'
                  : canJoin
                    ? 'dashboard.leaderboard.settingText'
                    : 'dashboard.leaderboard.agentOnly',
              )}
            </span>
            {!hasJoined && canJoin && (
              <Button onPress={onJoin}>{t('dashboard.leaderboard.join')}</Button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
