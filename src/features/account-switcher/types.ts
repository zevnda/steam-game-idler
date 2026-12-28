import type { AchievementUnlockerState } from '@/features/achievement-unlocker/types'
import type { FarmingState } from '@/features/card-farming/types'

export type AccountFeature = 'cardFarming' | 'achievementUnlocker' | 'autoIdle'

// Mirrors src-tauri/src/history/mod.rs::Counts, which leaves out whatever is zero.
export interface HistoryCounts {
  idleSecs?: number
  cards?: number
  achievements?: number
  freeGames?: number
  badges?: number
  itemsListed?: number
}

export interface AccountActivity {
  farming: FarmingState
  unlocker: AchievementUnlockerState
  // App ids per owner, see src-tauri/src/idling/claims.rs
  claims: Record<string, number[]>
  isAutoIdleRunning: boolean
  unlockerQueueLength: number
  // Only games that are switched on
  autoIdleQueueLength: number
}
