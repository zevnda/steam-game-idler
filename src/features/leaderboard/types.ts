import type { ProTier } from '@/shared/utils/subscriptionAccess'

// What can be ranked. Named and ordered like the leaderboard server's boards, see utils/boards.ts.
export type BoardMetric =
  'minutes' | 'cards' | 'achievements' | 'freeGames' | 'badges' | 'packs' | 'gems' | 'streak'

export type BoardPeriod = 'month' | 'last' | 'all'

export interface Player {
  // What the public board calls them. Never their Steam ID.
  id: string
  name: string
  avatar: string | null
  tier: ProTier
  // Days in a row right now. `scores.streak` is the longest in the period.
  streakNow: number
  scores: Record<BoardMetric, number>
}

export interface Board {
  // `2026-12` or `all`
  period: string
  // When the server last made this board, in milliseconds
  madeAt: number
  // When the month ends for everyone, in milliseconds. Null for all time.
  endsAt: number | null
  isFinal: boolean
  totals: Record<string, number>
  players: Player[]
}

// In the list without a score, so without a place
export interface UnrankedPlayer extends Player {
  place: null
  value: 0
  moved: null
}

export interface RankedPlayer extends Player {
  place: number
  value: number
  // Places gained since yesterday, negative for lost. Null if that isn't known.
  moved: number | null
}
