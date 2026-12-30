import { usePlayingSessionStore } from '@/shared/stores/playingSessionStore'
import { useSessionStore } from '@/shared/stores/sessionStore'

// Set while everything on the active account is paused, because another Steam session on it is playing
// a game.
export const useActivePause = () => {
  const activeKey = useSessionStore(state => state.activeAccountKey)
  return usePlayingSessionStore(state => (activeKey ? state.entries[activeKey] : undefined))
}
