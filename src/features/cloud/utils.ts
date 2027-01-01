import type { SignedInAccount } from '@/shared/stores/sessionStore'
import type { CloudMembership, CloudState } from './types'
import { collectFromCloud, followCloud } from './move'
import { useCloudStore } from '@/shared/stores/cloudStore'
import { getAccountKey } from '@/shared/stores/sessionStore'
import { invoke } from '@/shared/utils/invoke'

export const refreshCloudMembership = async (account: SignedInAccount) => {
  const key = getAccountKey(account)
  const { set, setFailed, setState } = useCloudStore.getState()
  if (account.mode !== 'agent') {
    set(key, null)
    return
  }
  try {
    const membership = await invoke<CloudMembership | null>('get_cloud_membership', { account })
    set(key, membership)
    if (membership?.status === 'accepted') {
      await followCloud(account, await invoke<CloudState>('connect_cloud', { account }))
      await collectFromCloud(account)
    } else {
      // Nothing of theirs is there any more, so it's back to running here
      setState(key, { online: true, device: null, accounts: [] })
    }
  } catch (error) {
    console.error('Error in (get_cloud_membership):', error)
    setFailed(key)
  }
}

// Let in, but no account added yet. Until when that has to happen, or null if there's nothing to do.
export const cloudStartBy = (membership?: CloudMembership | null) =>
  membership?.status === 'accepted' ? membership.startBy : null

// "6:07 PM" today, "Jan 1, 6:07 PM" before that
export const formatCloudMoment = (seconds: number) => {
  const moment = new Date(seconds * 1000)
  const isToday = moment.toDateString() === new Date().toDateString()
  return moment.toLocaleString('en-US', {
    ...(isToday ? {} : { month: 'short', day: 'numeric' }),
    hour: 'numeric',
    minute: '2-digit',
  })
}

export const formatCloudDeadline = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

// For the errors somebody can act on. Null for the rest.
export const cloudErrorText = (code: string, name: string) => {
  if (code === 'cloud_other_account')
    return `That was another account. Please sign in with ${name}.`
  if (code === 'cloud_account_elsewhere') return "This account is in somebody else's Cloud."
  if (code.startsWith('cloud_places_full')) return 'Your spot is taken by another account.'
  if (code === 'cloud_stopped_by_us') {
    return 'The Cloud is down for maintenance. Please try again later.'
  }
  if (code === 'cloud_sign_in_refused') return "Steam didn't accept the sign-in. Please try again."
  return null
}
