import type { ProTier } from '@/shared/utils/subscriptionAccess'
import type { Board, BoardMetric, Player, RankedPlayer } from '../types'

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

// Everyone has a place of their own. With the same score, whoever idled the most goes first: names would
// favor anyone called "AAA". The ID only keeps the order the same when even that is equal.
const placesOf = (metric: BoardMetric, players: Pick<Player, 'id' | 'scores'>[]) => {
  const least = LEAST[metric] ?? 1
  const sorted = players
    .filter(({ scores }) => scores[metric] >= least)
    .sort(
      (a, b) =>
        b.scores[metric] - a.scores[metric] ||
        b.scores.minutes - a.scores.minutes ||
        a.id.localeCompare(b.id),
    )
  return new Map(sorted.map(({ id }, index) => [id, index + 1]))
}

// The players who have any of this, best first. `earlier` is yesterday's board, which only says
// something about today if it's for the same month.
export const rank = (board: Board, metric: BoardMetric, earlier: RawEarlierBoard | null) => {
  const places = placesOf(metric, board.players)
  const before =
    earlier?.period === board.period
      ? placesOf(
          metric,
          earlier.players.map(([id, ...values]) => ({ id, scores: scoresOf(values) })),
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
    .sort((a, b) => a.place - b.place)
}

// What it takes to get past the player just above, or null in first place. With the same score the hours
// decide, so somebody who has idled less needs one more than that.
export const nextPlace = (ranked: RankedPlayer[], me: RankedPlayer) => {
  const above = ranked.find(({ place }) => place === me.place - 1)
  if (!above) return null
  const winsTie = me.scores.minutes > above.scores.minutes
  return { place: above.place, amount: above.value - me.value + (winsTie ? 0 : 1) }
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
