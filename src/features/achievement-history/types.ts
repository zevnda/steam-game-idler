// Mirrors src-tauri/src/history/achievements.rs.

export interface AchievementChange {
  id: string
  atMs: number
  undone: boolean
}

// Changes to one game that belong together: everything one Achievement Unlocker session unlocked in it,
// or a single action in the Achievement Manager. `unlocked` is true for all of its changes or none.
export interface AchievementRun {
  id: string
  source: 'unlocker' | 'manager'
  appId: number
  unlocked: boolean
  // Oldest first, never empty.
  changes: AchievementChange[]
}
