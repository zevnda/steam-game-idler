import type { SteamCookies } from '@/features/card-farming/types'
import { useEffect } from 'react'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'
import { useSteamCookiesStore } from '@/shared/stores/steamCookiesStore'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'
import { logFrontendInfo } from '@/shared/utils/frontendLogging'
import { invoke } from '@/shared/utils/invoke'
import {
  clearSavedSteamCookies,
  isSteamSessionCode,
} from '@/shared/utils/steamCommunitySessionExpired'
import { hasGamerAccess } from '@/shared/utils/subscriptionAccess'

// Tells an open Boosters tab to load again
export const DAILY_PACKS_MADE_EVENT = 'daily-booster-packs-made'

// Usually nothing's due, and then Steam isn't asked anything (see booster_list.rs)
const CHECK_INTERVAL_MS = 10 * 60 * 1000
// By then everyone's signed in and the subscription is known
const FIRST_CHECK_MS = 60 * 1000

// Mounted once in DashboardShell. Makes the day's booster packs from every signed-in account's daily list,
// which is Gamer-tier. Everything is read again on each check, so a downgrade or sign-out counts from the
// next one. Cookies work like useAutoFarmCards: Local Sign-in only uses ones that were saved before.
export const useDailyBoosterPacks = () => {
  useEffect(() => {
    let isChecking = false

    const check = async () => {
      if (isChecking) return
      isChecking = true
      for (const account of Object.values(useSessionStore.getState().accounts)) {
        if (!hasGamerAccess(useSubscriptionStore.getState().subscriptionTier)) break
        let manualCookies: SteamCookies | null = null
        if (account.mode !== 'agent') {
          const entry = useSteamCookiesStore.getState().entries[getAccountKey(account)]
          if (!entry?.savedCookies) continue
          manualCookies = entry.savedCookies as SteamCookies
        }
        try {
          const made = await invoke<number>('make_daily_booster_packs', { account, manualCookies })
          if (made === 0) continue
          logFrontendInfo('useDailyBoosterPacks', 'made the daily booster packs', { made })
          window.dispatchEvent(new Event(DAILY_PACKS_MADE_EVENT))
        } catch (error) {
          console.error('Error in (make_daily_booster_packs):', error)
          if (account.mode !== 'agent' && isSteamSessionCode(String(error))) {
            clearSavedSteamCookies(account)
          }
        }
      }
      isChecking = false
    }

    const first = setTimeout(check, FIRST_CHECK_MS)
    const timer = setInterval(check, CHECK_INTERVAL_MS)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [])
}
