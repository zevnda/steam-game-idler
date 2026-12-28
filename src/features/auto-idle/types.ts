// Mirrors src-tauri/src/auto_idle/mod.rs's `AutoIdleEntry` (serde `rename_all = "camelCase"`).
export interface AutoIdleEntry {
  appId: number
  name: string
  enabled: boolean
  // Keeps idling while the rest of the queue rotates. Left out when adding a game.
  pinned?: boolean
}

// Mirrors src-tauri/src/auto_idle/settings.rs's `AutoIdleSettings`.
export interface AutoIdleSettings {
  // Minutes between rotations; 0 = never. Gamer tier - see AutoIdleSettingsTab.tsx.
  rotationIntervalMinutes: number
  // Only matters while rotation is on
  leastPlayedFirst: boolean
}
