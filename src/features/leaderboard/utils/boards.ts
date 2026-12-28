import type { ProTier } from '@/shared/utils/subscriptionAccess'
import type { Board, BoardMetric, RankedPlayer } from '../types'

// A player is a plain list to keep the boards small. The order is the server's (sgi-leaderboard,
// src/boards.ts), and yesterday's boards have only the ID and the scores.
const SCORES: BoardMetric[] = [
  'minutes',
  'cards',
  'achievements',
  'freeGames',
  'badges',
  'packs',
  'gems',
  'streak',
]

type RawPlayer = [string, string | null, string | null, ProTier, number, ...number[]]
type RawEarlierPlayer = [string, ...number[]]

export interface RawBoard extends Omit<Board, 'players'> {
  players: RawPlayer[]
}

export interface RawEarlierBoard {
  period: string
  players: RawEarlierPlayer[]
}

const scoresOf = (values: number[]) =>
  Object.fromEntries(SCORES.map((metric, index) => [metric, values[index] ?? 0])) as Record<
    BoardMetric,
    number
  >

export const readBoard = ({ players, ...board }: RawBoard) => {
  const read: Board = {
    ...board,
    players: players.map(([id, name, avatar, tier, streakNow, ...scores]) => ({
      id,
      name: name || '?',
      avatar,
      tier,
      streakNow,
      scores: scoresOf(scores),
    })),
  }
  return read
}

// Less than this is nothing yet. A few minutes would show as 0 hours.
const LEAST: Partial<Record<BoardMetric, number>> = { minutes: 6 }

// Everyone with the same score shares a place, and the next one is as far down as there are people
// above it: 1, 2, 2, 4.
const placesOf = (metric: BoardMetric, scores: [string, number][]) => {
  const least = LEAST[metric] ?? 1
  const sorted = scores.filter(([, value]) => value >= least).sort((a, b) => b[1] - a[1])
  const places = new Map<string, number>()
  let place = 1
  sorted.forEach(([id, value], index) => {
    if (index > 0 && value < sorted[index - 1][1]) place = index + 1
    places.set(id, place)
  })
  return places
}

// The players who have any of this, best first. `earlier` is yesterday's board, which only says
// something about today if it's for the same month.
export const rank = (board: Board, metric: BoardMetric, earlier: RawEarlierBoard | null) => {
  const places = placesOf(
    metric,
    board.players.map(({ id, scores }) => [id, scores[metric]]),
  )
  const before =
    earlier?.period === board.period
      ? placesOf(
          metric,
          earlier.players.map(([id, ...values]) => [id, scoresOf(values)[metric]]),
        )
      : null
  return board.players
    .flatMap(player => {
      const place = places.get(player.id)
      if (place === undefined) return []
      const earlierPlace = before?.get(player.id)
      const ranked: RankedPlayer = {
        ...player,
        place,
        value: player.scores[metric],
        moved: earlierPlace === undefined ? null : earlierPlace - place,
      }
      return [ranked]
    })
    .sort((a, b) => a.place - b.place || a.name.localeCompare(b.name))
}

// Who won last month. Nobody until its late scores are in.
export const winnersOf = (last: Board | null, metric: BoardMetric) =>
  new Set(
    last?.isFinal
      ? rank(last, metric, null)
          .filter(({ place }) => place === 1)
          .map(({ id }) => id)
      : [],
  )
