import type { Ref } from 'react'
import type { RankedPlayer } from '../types'
import { Moved, PlayerName, PlayerPicture, Streak, tierRing } from './PlayerParts'
import { cn } from '@heroui/react'
import { TierBadge } from '@/shared/components/TierBadge'
import { CrownIcon } from '@/shared/icons'

interface PlayerRowProps {
  ref?: Ref<HTMLLIElement>
  player: RankedPlayer
  // The first place's, for the bar
  best: number
  // Won last month
  isWinner: boolean
  isMe: boolean
  format: (value: number) => string
}

export const PlayerRow = ({ ref, player, best, isWinner, isMe, format }: PlayerRowProps) => (
  <li
    ref={ref}
    className={cn(
      'leaderboard-row flex items-center gap-3 rounded-2xl px-3 py-2',
      player.tier && `leaderboard-row--${player.tier}`,
      isMe && 'leaderboard-row--me',
    )}
  >
    <span
      className={cn(
        'w-10 shrink-0 text-center text-base font-black tabular-nums',
        !isMe && 'text-muted',
      )}
    >
      {player.place}
    </span>
    <Moved by={player.moved} />
    <PlayerPicture className={tierRing(player)} player={player} size={40} />
    <span className='flex min-w-0 flex-1 items-center gap-2'>
      <PlayerName className='text-sm' player={player} />
      {isWinner && <CrownIcon className='text-[#ffc21f]' fontSize={16} />}
      {player.tier && <TierBadge className='shrink-0' tier={player.tier} />}
      <Streak days={player.streakNow} />
    </span>
    <span aria-hidden className='hidden h-1.5 w-40 rounded-full bg-foreground/8 @3xl:block'>
      <span
        className='stats-meter block h-full rounded-full'
        style={{ width: `${Math.max(3, (player.value / best) * 100)}%` }}
      />
    </span>
    <span className='w-24 shrink-0 text-right text-base font-extrabold tabular-nums'>
      {format(player.value)}
    </span>
  </li>
)
