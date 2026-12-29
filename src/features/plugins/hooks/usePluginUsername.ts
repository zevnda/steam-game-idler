import { useSessionStore } from '@/shared/stores/sessionStore'

// The account whose plugins are shown. None with Local Sign-in, which plugins don't work with.
export const usePluginUsername = () =>
  useSessionStore(state => (state.account?.mode === 'agent' ? state.account.username : null))
