import { create } from 'zustand'

export type CurrentOs = 'windows' | 'linux' | 'macos'

interface PlatformStore {
  // `null` only while the exported HTML is hydrated (see usePlatform, mounted once at root in
  // `_app.tsx`), and in an ordinary browser. Every consumer treats `null` the same as "windows" (the
  // only OS this app shipped on before Linux support existed).
  currentOs: CurrentOs | null
  setCurrentOs: (os: CurrentOs) => void
  // Whether the webview is too slow for the app's ambient animations (`needs_reduced_motion` in
  // src-tauri/src/platform.rs - keyed on the running WebKitGTK version, always `false` on
  // Windows). Same `null`-fails-open convention as `currentOs`: animations stay on until a
  // confirmed `true`.
  forceReducedMotion: boolean | null
  setForceReducedMotion: (value: boolean) => void
}

// Linux and macOS ship agent mode only - no CLI-mode sign-in, no local Steam client fallback.
export const isAgentOnlyOs = (os: CurrentOs | null | undefined) => os === 'linux' || os === 'macos'

export const usePlatformStore = create<PlatformStore>(set => ({
  currentOs: null,
  setCurrentOs: os => set({ currentOs: os }),
  forceReducedMotion: null,
  setForceReducedMotion: value => set({ forceReducedMotion: value }),
}))
