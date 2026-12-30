import type { RankedPlayer } from '../types'
import { CountUp, PlayerName, PlayerPicture, Streak } from './PlayerParts'
import { cn } from '@heroui/react'
import { TierBadge } from '@/shared/components/TierBadge'
import { CrownIcon } from '@/shared/icons'

// By place, the winner first
const STEPS = [
  { height: 'h-24', delay: 520 },
  { height: 'h-19', delay: 340 },
  { height: 'h-15', delay: 180 },
]

interface PodiumProps {
  // The best three, or fewer
  players: RankedPlayer[]
  format: (value: number) => string
}

export const Podium = ({ players, format }: PodiumProps) => (
  <div className='relative mx-auto flex w-full max-w-2xl items-end justify-center gap-3 px-4 pt-4'>
    {/* The winner in the middle */}
    {[1, 0, 2].map(step => {
      const player = players[step]
      const { height, delay } = STEPS[step]
      const isFirst = step === 0
      // All three steps are there from the start
      if (!player) {
        return (
          <div key={step} className='min-w-0 flex-1'>
            <div className={cn('leaderboard-block rounded-t-2xl', height)} />
          </div>
        )
      }
      return (
        <div
          key={player.id}
          className={cn('flex min-w-0 flex-1 flex-col items-center', isFirst && 'z-1')}
        >
          <div
            className='leaderboard-pop flex w-full flex-col items-center'
            style={{ animationDelay: `${delay}ms` }}
          >
            {isFirst && (
              <CrownIcon className='leaderboard-crown mb-1 text-[#ffc21f]' fontSize={34} />
            )}
            <PlayerPicture
              className={cn('p-0.75', `leaderboard-medal--${player.place}`)}
              player={player}
              size={isFirst ? 86 : 66}
            />
            <PlayerName
              className={cn('mt-2 max-w-full', isFirst ? 'text-xl' : 'text-base')}
              player={player}
            />
            <span className='mt-1 flex h-5 items-center gap-1.5'>
              {player.tier && <TierBadge tier={player.tier} />}
              <Streak days={player.streakNow} />
            </span>
          </div>
          <div
            className={cn(
              'leaderboard-block mt-2.5 flex w-full flex-col items-center justify-center rounded-t-2xl',
              height,
            )}
          >
            <CountUp
              className={cn('font-black text-white', isFirst ? 'text-3xl' : 'text-2xl')}
              format={format}
              to={player.value}
            />
          </div>
        </div>
      )
    })}
  </div>
)
