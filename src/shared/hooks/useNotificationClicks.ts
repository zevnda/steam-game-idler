import { onAction } from '@tauri-apps/plugin-notification'
import { useEffect, useRef } from 'react'
import { useRouter } from 'next/router'
import { logFrontendInfo, logFrontendWarn } from '@/shared/utils/frontendLogging'
import { invoke } from '@/shared/utils/invoke'
import { navigateWithPageTransition } from '@/shared/utils/pageTransition'

// A click on one of our notifications brings SGI to the front, on the page it's about. Windows only reports a
// click while the notification pops up, not later in its list. Mounted once from DashboardShell.
export const useNotificationClicks = () => {
  const router = useRouter()
  // The router is a new one after every page change, and each new listener would notice the same click again
  const latestRouter = useRef(router)
  useEffect(() => {
    latestRouter.current = router
  }, [router])

  useEffect(() => {
    const listener = onAction(({ actionId, notification }) => {
      if (actionId !== 'tap') return
      const href = notification?.extra?.href
      logFrontendInfo('useNotificationClicks', 'notification clicked', { href })
      void invoke('show_window')
      if (typeof href === 'string') void navigateWithPageTransition(latestRouter.current, href)
    })
    listener.catch(error =>
      logFrontendWarn('useNotificationClicks', "clicks can't be noticed", { error: String(error) }),
    )
    return () => {
      listener.then(({ unregister }) => unregister()).catch(() => {})
    }
  }, [])
}
