import type { AccountKey } from '@/shared/stores/sessionStore'
import type { ProTier } from '@/shared/utils/subscriptionAccess'
import { useCloudStore } from '@/shared/stores/cloudStore'

// Cloud includes everything in Gamer, whatever plan the account has on this computer. The server decides
// who may use it, so this opens nothing by itself.
export const tierOf = (accountKey: AccountKey, tier: ProTier) =>
  useCloudStore.getState().running[accountKey] ? 'gamer' : tier
