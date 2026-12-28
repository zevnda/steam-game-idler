import { useEffect } from 'react'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'
import { invoke } from '@/shared/utils/invoke'

// Gives the backend the license key to send along with the scores, because it's the leaderboard's
// server that finds out which PRO look an account gets. Mounted once in DashboardShell.
export const useLeaderboardLicense = () => {
  const isSubscribed = useSubscriptionStore(state => state.isSubscribed)

  useEffect(() => {
    if (isSubscribed === null) return
    invoke('set_leaderboard_license', {
      licenseKey: isSubscribed ? localStorage.getItem('licenseKey') : null,
    }).catch(error => console.error('Error in (set_leaderboard_license):', error))
  }, [isSubscribed])
}
