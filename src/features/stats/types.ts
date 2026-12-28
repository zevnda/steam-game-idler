// Mirrors src-tauri/src/history/mod.rs::Counts, which leaves out whatever is zero.
export interface HistoryCounts {
  idleSecs?: number
  cards?: number
  achievements?: number
  freeGames?: number
  badges?: number
  itemsListed?: number
  autoCards?: number
  autoAchievements?: number
  autoFreeGames?: number
  dupesListed?: number
  gamesRotated?: number
  autoBoosters?: number
}

export type Metric = 'idleSecs' | 'cards' | 'achievements' | 'freeGames' | 'badges' | 'itemsListed'

// Keyed `2026-12`
export type HistoryTotals = Record<string, HistoryCounts>

interface GameCounts {
  appId: number
  counts: HistoryCounts
}

// Mirrors src-tauri/src/history/stats.rs::Detail. Empty without Gamer.
export interface HistoryDetail {
  // Keyed `2026-12-31`
  days: Record<string, HistoryCounts>
  // The top ones for each count
  games: GameCounts[]
  gameCount: number
  // The game that idled the longest in each month, keyed `2026-12`
  monthGames: Record<string, GameCounts>
}

// A whole year when there's no month. Months count from 1.
export interface Period {
  year: number
  month: number | null
}
