import type { CloudAnswers, CloudMembership } from '../types'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { refreshCloudMembership } from '../utils'
import { toast } from '@heroui/react'
import { useCloudStore } from '@/shared/stores/cloudStore'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'
import { logFrontendInfo } from '@/shared/utils/frontendLogging'
import { invoke } from '@/shared/utils/invoke'

// Where the active account is with Cloud. `membership` is undefined while that isn't known, and null
// if it never asked for it on this computer.
export const useCloudMembership = () => {
  const { t } = useTranslation()
  const account = useSessionStore(state => state.account)
  const key = account ? getAccountKey(account) : null
  const membership = useCloudStore(state => (key ? state.entries[key] : undefined))
  const failed = useCloudStore(state => Boolean(key && state.failed[key]))
  const [isBusy, setIsBusy] = useState(false)

  const refresh = useCallback(async () => {
    if (account) await refreshCloudMembership(account)
  }, [account])

  // Resolves to whether it worked
  const apply = async (answers: CloudAnswers, email: string) => {
    if (!key) return false
    setIsBusy(true)
    try {
      const applied = await invoke<CloudMembership>('apply_for_cloud', {
        account,
        answers,
        email: email.trim() || null,
        plan: useSubscriptionStore.getState().subscriptionTier,
      })
      logFrontendInfo('useCloudMembership', 'applied for the beta')
      useCloudStore.getState().set(key, applied)
      // They were in already, on another computer: what's in their Cloud has to show here too
      if (applied.status === 'accepted') await refresh()
      return true
    } catch (error) {
      console.error('Error in (apply_for_cloud):', error)
      toast.danger(
        String(error).includes('cloud_same_computer')
          ? 'You already joined with another Steam account on this PC.'
          : t('common.errors.generic', { code: String(error) }),
      )
      return false
    } finally {
      setIsBusy(false)
    }
  }

  // For somebody who joined on another PC. Resolves to whether they're in, or on the list.
  const connect = async () => {
    if (!key) return false
    setIsBusy(true)
    try {
      const found = await invoke<CloudMembership>('connect_this_computer', { account })
      logFrontendInfo('useCloudMembership', 'connected this computer', { status: found.status })
      useCloudStore.getState().set(key, found)
      if (found.status === 'accepted') await refresh()
      if (found.status === 'accepted' || found.status === 'waiting') return true
      toast.warning("This Steam account hasn't joined the beta yet.")
    } catch (error) {
      console.error('Error in (connect_this_computer):', error)
      toast.danger(t('common.errors.generic', { code: String(error) }))
    } finally {
      setIsBusy(false)
    }
    return false
  }

  return {
    membership,
    failed,
    // The Cloud signs in to Steam by itself, so it can't use the Steam client on this computer
    canApply: account?.mode === 'agent',
    isBusy,
    apply,
    connect,
    refresh,
  }
}
