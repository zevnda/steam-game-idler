import type { CloudState } from '../types'
import { listen } from '@tauri-apps/api/event'
import { useEffect } from 'react'
import { followCloud } from '../move'
import { refreshCloudMembership } from '../utils'
import { useSessionStore } from '@/shared/stores/sessionStore'

const REFRESH_INTERVAL_MS = 5 * 60 * 1000

// Matches src-tauri/src/cloud/live.rs's STATE_EVENT
const STATE_EVENT = 'cloud-state-changed'

// Mounted once in DashboardShell, so somebody who's let in hears about it on whatever page they are,
// and also while the window is hidden. Accounts that never asked for Cloud send nothing. The ones that
// are in get their connection from here as well, see refreshCloudMembership.
export const useCloudSync = () => {
  const accounts = useSessionStore(state => state.accounts)

  useEffect(() => {
    const unlisten = listen<CloudState & { account: string }>(STATE_EVENT, ({ payload }) => {
      const { account, ...state } = payload
      // Rust knows the account by its username in lower case
      const key = Object.keys(accounts).find(key => key.toLowerCase() === `agent:${account}`)
      if (key) void followCloud(accounts[key], state)
    })
    const refresh = () => {
      for (const account of Object.values(accounts)) void refreshCloudMembership(account)
    }
    refresh()
    const timer = setInterval(refresh, REFRESH_INTERVAL_MS)
    return () => {
      clearInterval(timer)
      unlisten.then(stop => stop())
    }
  }, [accounts])
}
