import type { Player } from '../types'
import { useEffect, useState } from 'react'
import { cn } from '@heroui/react'
import Image from 'next/image'
import { ArrowDownIcon, ArrowUpIcon, FlameIcon } from '@/shared/icons'

// A streak this long is worth showing next to a name
const LONG_STREAK = 7

export const PlayerName = ({ player, className }: { player: Player; className?: string }) => (
  <span
    className={cn(
      'min-w-0 truncate font-bold',
      player.tier && `leaderboard-name--${player.tier}`,
      className,
    )}
    title={player.name}
  >
    {player.name}
  </span>
)

export const PlayerPicture = ({
  player,
  size,
  className,
}: {
  player: Player
  size: number
  className?: string
}) => (
  <span
    className={cn('block shrink-0 rounded-full p-0.5', className)}
    style={{ width: size, height: size }}
  >
    <span className='flex size-full items-center justify-center overflow-hidden rounded-full bg-surface-secondary'>
      {player.avatar ? (
        <Image
          unoptimized
          alt=''
          className='size-full object-cover'
          height={size}
          src={player.avatar}
          width={size}
        />
      ) : (
        <span className='font-black text-muted' style={{ fontSize: size * 0.4 }}>
          {player.name[0]?.toUpperCase()}
        </span>
      )}
    </span>
  </span>
)

export const tierRing = (player: Player) => `leaderboard-ring--${player.tier ?? 'free'}`

export const Streak = ({ days }: { days: number }) =>
  days >= LONG_STREAK && (
    <span className='leaderboard-streak inline-flex shrink-0 items-center gap-0.5 text-xs font-bold tabular-nums'>
      <FlameIcon fontSize={14} />
      {days}
    </span>
  )

// Places gained or lost since yesterday. Takes up its room even when there's nothing to say, so that
// the names line up.
export const Moved = ({ by }: { by: number | null }) => (
  <span
    className={cn(
      'flex w-9 shrink-0 items-center justify-center text-xs font-bold tabular-nums',
      !by ? 'text-muted' : by > 0 ? 'text-success' : 'text-danger',
    )}
  >
    {by === 0 && '–'}
    {!!by && (by > 0 ? <ArrowUpIcon fontSize={13} /> : <ArrowDownIcon fontSize={13} />)}
    {!!by && Math.abs(by)}
  </span>
)

const COUNT_MS = 900
// Counting starts here, because a 0 would look like the score for a moment
const COUNT_FROM = 0.5
// Smaller ones would only jump once or twice
const LEAST_TO_COUNT = 100

// Counts up to a number when it first appears. Later changes are just shown.
export const CountUp = ({
  to,
  format,
  className,
}: {
  to: number
  format: (value: number) => string
  className?: string
}) => {
  const [progress, setProgress] = useState(() =>
    to < LEAST_TO_COUNT || window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 1
      : COUNT_FROM,
  )
  const isCounting = progress < 1

  useEffect(() => {
    if (!isCounting) return
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const passed = Math.min(1, Math.max(0, now - start) / COUNT_MS)
      setProgress(1 - (1 - COUNT_FROM) * (1 - passed) ** 4)
      if (passed < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [isCounting])

  return <span className={cn('tabular-nums', className)}>{format(Math.round(to * progress))}</span>
}
