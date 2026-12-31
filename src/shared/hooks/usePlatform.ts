import { useEffect, useLayoutEffect } from 'react'
import { usePlatformStore } from '@/shared/stores/platformStore'
import { invoke } from '@/shared/utils/invoke'

// Root-mounted once in `_app.tsx`, same reasoning as useZoomControls/useTheme/useContextMenu -
// the pre-dashboard sign-in landing page is the first place this needs to be known (hiding the
// CLI-mode sign-in option on Linux), so it can't wait for DashboardShell. `needs_reduced_motion` is
// fixed for the process's lifetime (the loaded WebKitGTK can't change without a restart), so it's
// fetched once and cached in platformStore rather than each consumer invoking it separately.
export function usePlatform() {
  // Set by `os_script` (src-tauri/src/platform.rs) before the page loads. Not the store's initial
  // value, because the exported HTML was rendered without it and hydration has to match that. A
  // layout effect applies it before the first frame React draws.
  useLayoutEffect(() => {
    if (window.__SGI_OS__) usePlatformStore.getState().setCurrentOs(window.__SGI_OS__)
  }, [])

  useEffect(() => {
    invoke<boolean>('needs_reduced_motion')
      .then(value => usePlatformStore.getState().setForceReducedMotion(value))
      .catch(error => {
        console.error('Error in (needs_reduced_motion):', error)
      })
  }, [])
}
