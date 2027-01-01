import type { CloudMembership, CloudState } from '@/features/cloud/types'
import type { AccountKey } from './sessionStore'
import { create } from 'zustand'

const RUNNING_KEY = 'sgi.cloud.running'

// Remembered, because SGI has to know it before it's connected: whatever starts by itself when the app opens
// would otherwise start on this computer as well.
function readRunning() {
  try {
    return JSON.parse(localStorage.getItem(RUNNING_KEY) ?? '{}') as Record<AccountKey, boolean>
  } catch {
    return {}
  }
}

interface CloudStore {
  // Where each account is with Cloud. No entry while that isn't known, and null if it never asked for
  // it on this computer. Kept current by useCloudSync.
  entries: Record<AccountKey, CloudMembership | null>
  failed: Record<AccountKey, boolean>
  // The connection to each account's Cloud. No entry before it was opened.
  states: Record<AccountKey, CloudState>
  // Whether an account runs in the Cloud rather than here. invoke.ts sends its commands there then.
  running: Record<AccountKey, boolean>
  // The accounts that are on their way to the Cloud right now
  moving: Record<AccountKey, boolean>
  // When an account last moved to or from the Cloud, for as long as the app is open
  movedAt: Record<AccountKey, number>
  // Set by "Set it up", so the Cloud page opens the sign-in straight away
  isAddingNext: boolean
  setAddingNext: (isAddingNext: boolean) => void
  setMoving: (key: AccountKey, isMoving: boolean) => void
  setState: (key: AccountKey, state: CloudState) => void
  set: (key: AccountKey, membership: CloudMembership | null) => void
  setFailed: (key: AccountKey) => void
}

export const useCloudStore = create<CloudStore>(set => ({
  entries: {},
  failed: {},
  states: {},
  running: typeof window === 'undefined' ? {} : readRunning(),
  moving: {},
  movedAt: {},
  isAddingNext: false,
  setAddingNext: isAddingNext => set({ isAddingNext }),
  setMoving: (key, isMoving) => set(state => ({ moving: { ...state.moving, [key]: isMoving } })),
  setState: (key, cloud) =>
    set(state => {
      const states = { ...state.states, [key]: cloud }
      // While it can't be reached, the last answer still counts
      if (!cloud.online) return { states }
      const isRunning = cloud.accounts.some(
        account =>
          `agent:${account.username}` === key.toLowerCase() && account.status !== 'stopped',
      )
      if (Boolean(state.running[key]) === isRunning) return { states }
      const running = { ...state.running, [key]: isRunning }
      localStorage.setItem(RUNNING_KEY, JSON.stringify(running))
      return { states, running, movedAt: { ...state.movedAt, [key]: Date.now() } }
    }),
  set: (key, membership) =>
    set(state => ({
      entries: { ...state.entries, [key]: membership },
      failed: { ...state.failed, [key]: false },
    })),
  setFailed: key => set(state => ({ failed: { ...state.failed, [key]: true } })),
}))

// The account is signed in here as well, so both sides can report about it. Only the one it runs on counts.
export const isFromOtherSide = (key: AccountKey, isFromCloud?: boolean) =>
  Boolean(isFromCloud) !== Boolean(useCloudStore.getState().running[key])

// Changes whenever the account moved, or its Cloud can be reached again: time to ask how things are
export const useCloudSide = (key: AccountKey | null) =>
  useCloudStore(state =>
    key && state.running[key] ? (state.states[key]?.online ? 'cloud' : 'cloudOffline') : 'here',
  )
