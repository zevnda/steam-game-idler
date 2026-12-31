import type { RankedPlayer, UnrankedPlayer } from '../types'
import { useEffect, useRef, useState } from 'react'
import { PlayerRow } from './PlayerRow'

// Rows are added this many at a time while scrolling, since a board can have thousands of players. Not a
// virtualized list, because the podium above and the cards beside it scroll along with it.
const ROWS_AT_ONCE = 100

interface PlayerListProps {
  players: (RankedPlayer | UnrankedPlayer)[]
  winners: Set<string>
  myId: string | null
  format: (value: number) => string
}

export const PlayerList = ({ players, winners, myId, format }: PlayerListProps) => {
  const [count, setCount] = useState(ROWS_AT_ONCE)
  const endRef = useRef<HTMLLIElement>(null)
  const hasMore = players.length > count
  const best = Math.max(1, players[0]?.value ?? 0)

  useEffect(() => {
    if (!hasMore || !endRef.current) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setCount(current => current + ROWS_AT_ONCE)
    })
    observer.observe(endRef.current)
    return () => observer.disconnect()
    // Watches again after each step, or a very tall window would stop after the first
  }, [hasMore, count])

  return (
    <ol className='relative flex flex-col gap-1'>
      {players.slice(0, count).map(player => (
        <PlayerRow
          key={player.id}
          best={best}
          format={format}
          isMe={player.id === myId}
          isWinner={winners.has(player.id)}
          player={player}
        />
      ))}
      {/* Reached well before the last row, so there's never a stop */}
      {hasMore && (
        <li ref={endRef} aria-hidden className='pointer-events-none absolute bottom-0 h-200 w-px' />
      )}
    </ol>
  )
}
