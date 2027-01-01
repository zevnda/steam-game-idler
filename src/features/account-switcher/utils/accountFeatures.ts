import type { AchievementUnlockerSettings } from '@/features/achievement-unlocker/types'
import type { SteamCookies } from '@/features/card-farming/types'
import type { TranslationKey } from '@/i18n'
import type { SignedInAccount } from '@/shared/stores/sessionStore'
import type { ProTier } from '@/shared/utils/subscriptionAccess'
import type { AccountActivity, AccountFeature } from '../types'
import { errorMessageKey as unlockerErrorMessageKey } from '@/features/achievement-unlocker/utils/errorMessageKey'
import { resolveMaxConcurrentGames } from '@/features/achievement-unlocker/utils/resolveMaxConcurrentGames'
import { errorMessageKey as autoIdleErrorMessageKey } from '@/features/auto-idle/utils/errorMessageKey'
import { errorMessageKey as farmingErrorMessageKey } from '@/features/card-farming/utils/errorMessageKey'
import { getAccountKey } from '@/shared/stores/sessionStore'
import { tierOf } from '@/shared/utils/cloudTier'
import { invoke } from '@/shared/utils/invoke'
import { canResolveCookiesAutomatically } from '@/shared/utils/subscriptionAccess'

export const ACCOUNT_FEATURES: AccountFeature[] = ['cardFarming', 'achievementUnlocker', 'autoIdle']

export const FEATURE_LABEL_KEYS: Record<AccountFeature, TranslationKey> = {
  cardFarming: 'dashboard.sidebar.nav.cardFarming',
  achievementUnlocker: 'dashboard.sidebar.nav.achievementUnlocker',
  autoIdle: 'dashboard.sidebar.nav.autoIdle',
}

export const featureErrorKey = (feature: AccountFeature, code: string) => {
  if (feature === 'cardFarming') return farmingErrorMessageKey(code)
  if (feature === 'achievementUnlocker') return unlockerErrorMessageKey(code)
  return autoIdleErrorMessageKey(code)
}

export const isFeatureRunning = (activity: AccountActivity, feature: AccountFeature) => {
  if (feature === 'cardFarming') return activity.farming.isFarming
  if (feature === 'achievementUnlocker') return activity.unlocker.isRunning
  return activity.isAutoIdleRunning
}

// Card Farming finds its own games, so whether it has any is only known once it starts.
export const canStartFeature = (activity: AccountActivity, feature: AccountFeature) => {
  if (feature === 'achievementUnlocker') return activity.unlockerQueueLength > 0
  if (feature === 'autoIdle') return activity.autoIdleQueueLength > 0
  return true
}

// Starts a feature the way its own page does, for any signed-in account. `needsCookies` means Card
// Farming has no Steam Community session to use: it's found automatically with Gamer, and otherwise has
// to be entered on that account's Card Farming page once.
export const startFeature = async (
  account: SignedInAccount,
  feature: AccountFeature,
  plan: ProTier,
  // Carries on with what ran before the account moved, rather than starting anew
  isResuming = false,
) => {
  const tier = tierOf(getAccountKey(account), plan)
  if (feature === 'autoIdle') {
    await invoke('start_auto_idle_games', { account })
  } else if (feature === 'achievementUnlocker') {
    const settings = await invoke<AchievementUnlockerSettings>(
      'get_achievement_unlocker_settings',
      {
        account,
      },
    )
    await invoke('start_achievement_unlocker', {
      account,
      maxConcurrentGames: resolveMaxConcurrentGames(tier, settings.multipleGames),
      isResuming,
    })
  } else {
    const manualCookies = canResolveCookiesAutomatically(false, tier)
      ? null
      : await invoke<SteamCookies | null>('get_steam_credentials', { account })
    if (!canResolveCookiesAutomatically(manualCookies !== null, tier)) return 'needsCookies'
    await invoke('start_farming', { account, manualCookies })
  }
  return 'started'
}

export const stopFeature = async (account: SignedInAccount, feature: AccountFeature) => {
  if (feature === 'cardFarming') await invoke('stop_farming', { account })
  else if (feature === 'achievementUnlocker') await invoke('stop_achievement_unlocker', { account })
  else await invoke('stop_owner_idling', { account, owner: 'auto_idle' })
}
