import type { AchievementUnlockerState } from '@/features/achievement-unlocker/types'
import type { FarmingState } from '@/features/card-farming/types'
import type { AccountKey, SignedInAccount } from '@/shared/stores/sessionStore'
import type { CloudState } from './types'
import { startFeature } from '@/features/account-switcher/utils/accountFeatures'
import { fetchIdling, syncClaims } from '@/features/idling/hooks/useIdlingSync'
import { useCloudStore } from '@/shared/stores/cloudStore'
import { useGamesListStore } from '@/shared/stores/gamesListStore'
import { useIdlingStore } from '@/shared/stores/idlingStore'
import { getAccountKey } from '@/shared/stores/sessionStore'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'
import { logFrontendInfo, logFrontendWarn } from '@/shared/utils/frontendLogging'
import { callCloud, copySetupFromCloud, invoke } from '@/shared/utils/invoke'

const RUNNING_TIMEOUT_MS = 90_000

// Mirrors src-tauri/src/setup.rs::Setup
interface Setup {
  files: Record<string, unknown>
  orders: Record<string, unknown>
}

// What an account is busy with. Asked and started through `invoke`, so on whichever side it runs.
interface Activity {
  manual: number[]
  autoIdle: boolean
  farming: boolean
  unlocking: boolean
}

const getActivity = async (account: SignedInAccount) => {
  const [claims, autoIdle, farming, unlocker] = await Promise.all([
    invoke<Record<string, number[]>>('get_idle_claims', { account }),
    invoke<boolean>('get_auto_idle_running', { account }),
    invoke<FarmingState>('get_farming_state', { account }),
    invoke<AchievementUnlockerState>('get_achievement_unlocker_state', { account }),
  ])
  return {
    manual: claims.manual ?? [],
    autoIdle,
    farming: farming.isFarming,
    unlocking: unlocker.isRunning,
  } satisfies Activity
}

const isBusy = ({ manual, autoIdle, farming, unlocking }: Activity) =>
  manual.length > 0 || autoIdle || farming || unlocking

const attempt = async (what: string, work: () => Promise<unknown>) => {
  try {
    await work()
  } catch (error) {
    logFrontendWarn('cloud', `${what} didn't work`, { error: String(error) })
  }
}

const stopEverything = async (account: SignedInAccount) => {
  for (const command of ['stop_farming', 'stop_achievement_unlocker', 'stop_all_idling']) {
    await attempt(command, () => invoke(command, { account }))
  }
}

// One that doesn't start is no reason to leave out the rest
const startAgain = async (account: SignedInAccount, activity: Activity) => {
  const tier = useSubscriptionStore.getState().subscriptionTier
  if (activity.farming) await attempt('farming', () => startFeature(account, 'cardFarming', tier))
  if (activity.unlocking) {
    await attempt('unlocking', () => startFeature(account, 'achievementUnlocker', tier, true))
  }
  const games = useGamesListStore.getState().entries[getAccountKey(account)]?.games ?? []
  for (const appId of activity.manual) {
    const name = games.find(game => game.appId === appId)?.name ?? String(appId)
    await attempt('idling', () => invoke('toggle_manual_idle', { account, appId, name }))
  }
  if (activity.autoIdle) await attempt('auto idle', () => startFeature(account, 'autoIdle', tier))
  await readIdling(account)
}

// The page starts listening to the other side during a move, and can miss what was started meanwhile
const readIdling = (account: SignedInAccount) =>
  attempt('reading what idles', async () => {
    const key = getAccountKey(account)
    const { setAppIds, setClaimsByOwner } = useIdlingStore.getState()
    const { appIds, since } = await fetchIdling(account)
    setAppIds(key, appIds, since)
    syncClaims(key, account, setClaimsByOwner)
  })

// The Cloud says yes before it has signed in to Steam, and can't do anything until then
const waitUntilRunning = (key: AccountKey) =>
  new Promise<void>((resolve, reject) => {
    const check = () => {
      const account = useCloudStore
        .getState()
        .states[key]?.accounts.find(({ username }) => `agent:${username}` === key.toLowerCase())
      if (account?.status === 'running') finish(resolve)
      if (account?.status === 'paused') finish(() => reject('cloud_stopped_by_us'))
      if (account?.status === 'signed_out') finish(() => reject('cloud_sign_in_refused'))
    }
    const finish = (settle: () => void) => {
      clearTimeout(timer)
      unsubscribe()
      settle()
    }
    const timer = setTimeout(() => finish(() => reject('cloud_timed_out')), RUNNING_TIMEOUT_MS)
    const unsubscribe = useCloudStore.subscribe(check)
    check()
  })

// What the server said about an account while this computer is still stopping it. As soon as the store says that
// it runs in the Cloud, `invoke` sends everything there, also the orders to stop it here. Both would run then, and
// Steam lets only one of them play.
const held = new Map<AccountKey, CloudState | null>()

export const setCloudState = (account: SignedInAccount, state: CloudState) => {
  const key = getAccountKey(account)
  if (held.has(key)) held.set(key, state)
  else useCloudStore.getState().setState(key, state)
}

// Nothing runs here any more, so the newest of what was held back counts
const release = (account: SignedInAccount, state: CloudState) => {
  const key = getAccountKey(account)
  const newest = held.get(key) ?? state
  held.delete(key)
  setCloudState(account, newest)
}

const setRunning = async (account: SignedInAccount, running: boolean) =>
  setCloudState(account, await invoke<CloudState>('set_cloud_running', { account, running }))

// Whether the lists in the Cloud came from another computer than this one, see src-tauri/src/setup.rs
const hasOtherLists = async (account: SignedInAccount) => {
  const [theirs, ours] = await Promise.all([
    callCloud<string | null>(account, 'get_setup_mark'),
    invoke<string | null>('get_setup_mark', { account }),
  ])
  return theirs !== null && theirs !== ours
}

// When the next achievement is due changes all the time, and only matters when the unlocker runs
const PACING = 'achievement_unlocker_pacing'

const hasSameLists = async (account: SignedInAccount, ours: Setup) => {
  const theirs = await callCloud<Setup | null>(account, 'export_setup')
  if (!theirs) return false
  const comparable = ({ files, orders }: Setup) =>
    JSON.stringify([
      Object.entries(files)
        .filter(([name]) => name !== PACING)
        .sort(([a], [b]) => a.localeCompare(b)),
      orders,
    ])
  return comparable(theirs) === comparable(ours)
}

// An account runs in one place, and that side has the real lists and settings. So this side always
// stops before `start` lets the Cloud begin, and everything goes along: lists, settings, and what was
// running. If the Cloud doesn't take it, it all goes on here.
//
// With `isFollowing` it wasn't started here. If another computer did, the Cloud has that one's lists, and
// this computer takes those over instead of replacing them with its own older ones.
const move = async (
  account: SignedInAccount,
  start: () => Promise<CloudState>,
  isFollowing = false,
) => {
  const [activity, setup] = await Promise.all([
    getActivity(account),
    invoke<Setup>('export_setup', { account }),
  ])
  await stopEverything(account)
  let resumed: Activity
  try {
    release(account, await start())
    await waitUntilRunning(getAccountKey(account))
    // It may have seen this computer idle just now, and would wait a minute in case the user is playing
    if (account.mode === 'agent') {
      const { username } = account
      await attempt('skipping the wait', () =>
        callCloud(account, 'agent_other_side_stopped', { username }),
      )
    }
    // It goes on with what it did last time, but with the lists it had then
    resumed = await getActivity(account)
    // Mostly they're still the same. Then only what ran here has to be added, instead of starting everything twice
    const isSimple =
      !activity.farming && !activity.unlocking && !(activity.autoIdle && !resumed.autoIdle)
    if (isFollowing && isSimple && (await hasSameLists(account, setup))) {
      const added = activity.manual.filter(appId => !resumed.manual.includes(appId))
      logFrontendInfo('cloud', 'moved to the cloud, which goes on by itself', {
        added: added.length,
      })
      await startAgain(account, {
        manual: added,
        autoIdle: false,
        farming: false,
        unlocking: false,
      })
      return
    }
    if (isBusy(resumed)) await stopEverything(account)
    if (isFollowing && (await hasOtherLists(account))) {
      logFrontendInfo('cloud', 'keeping the lists another computer handed over')
    } else {
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions()
      await callCloud(account, 'import_setup', { setup, timeZone })
    }
  } catch (error) {
    if (useCloudStore.getState().running[getAccountKey(account)]) {
      await attempt('stopping it again', () => setRunning(account, false))
    }
    await startAgain(account, activity)
    throw error
  }
  // Both sides have the same ones now, and know it
  await attempt('copying the lists and settings', () => copySetupFromCloud(account))
  if (account.mode === 'agent') {
    const { username } = account
    await attempt('presence', async () => {
      const settings = await invoke('agent_get_presence_settings', { username })
      await callCloud(account, 'agent_set_presence_settings', { username, settings })
    })
  }
  const all = {
    manual: [...new Set([...activity.manual, ...resumed.manual])],
    autoIdle: activity.autoIdle || resumed.autoIdle,
    farming: activity.farming || resumed.farming,
    unlocking: activity.unlocking || resumed.unlocking,
  }
  logFrontendInfo('cloud', 'moved to the cloud', { ...all, manual: all.manual.length })
  await startAgain(account, all)
}

// Steam ended the Cloud's sign-in, and the user made a new one. It can't be asked what it was doing while it's signed out,
// and doesn't have to be: it remembers that, and starts it again.
export const signInAgain = async (account: SignedInAccount, start: () => Promise<CloudState>) => {
  setCloudState(account, await start())
  await waitUntilRunning(getAccountKey(account))
}

export const moveToCloud = async (
  account: SignedInAccount,
  start: () => Promise<CloudState>,
  isFollowing = false,
) => {
  const key = getAccountKey(account)
  const { setMoving } = useCloudStore.getState()
  setMoving(key, true)
  held.set(key, null)
  try {
    await move(account, start, isFollowing)
  } finally {
    held.delete(key)
    setMoving(key, false)
  }
}

// Takes over what the server says. It can also have been started from a phone, and then this computer
// has to stop and hand over just the same, or both would run. That's only for a computer it ran on
// before (`false` rather than nothing): a new one has no lists of its own yet, and would wipe the real ones.
export const followCloud = async (account: SignedInAccount, state: CloudState) => {
  const key = getAccountKey(account)
  const isRunning = state.accounts.some(
    ({ username, status }) => `agent:${username}` === key.toLowerCase() && status !== 'stopped',
  )
  const wasHere = useCloudStore.getState().running[key] === false
  if (state.online && isRunning && wasHere && !useCloudStore.getState().moving[key]) {
    logFrontendInfo('cloud', 'started from another device')
    await attempt('handing over', () => moveToCloud(account, async () => state, true))
    return
  }
  setCloudState(account, state)
}

// Fetches what the Cloud did since the last time into this computer's statistics, and a copy of its
// lists and settings. Whatever doesn't work now is still there the next time.
export const collectFromCloud = async (account: SignedInAccount) => {
  const key = getAccountKey(account)
  const { running, moving } = useCloudStore.getState()
  if (!running[key] || moving[key]) return
  await attempt('collecting the history', () => invoke('collect_cloud_history', { account }))
  await attempt('copying the lists and settings', () => copySetupFromCloud(account))
}

// Remembers what it was doing, for when it's started again
export const stopCloud = async (account: SignedInAccount) => {
  await collectFromCloud(account)
  await setRunning(account, false)
}

export const moveToThisPc = async (account: SignedInAccount) => {
  const activity = await getActivity(account)
  await stopEverything(account)
  await stopCloud(account)
  logFrontendInfo('cloud', 'moved to this computer', {
    ...activity,
    manual: activity.manual.length,
  })
  await startAgain(account, activity)
}

export const removeFromCloud = async (account: SignedInAccount) => {
  await collectFromCloud(account)
  setCloudState(account, await invoke<CloudState>('remove_from_cloud', { account }))
}
