import { useEffect, useState } from 'react'
import { isNewPlugin, usePluginsStore } from '@/shared/stores/pluginsStore'

// The ids of plugins to mark as new on the Plugins page. Opening the page counts as seeing them, which
// clears the sidebar's badge, but they stay marked here until the page is left.
export const useNewPlugins = () => {
  const [newIds, setNewIds] = useState<string[]>([])
  const list = usePluginsStore(state => state.list)

  useEffect(() => {
    if (!list) return
    const { plugins, seen, markSeen } = usePluginsStore.getState()
    // On a first visit everything is new, so marking each one would say nothing.
    const added = seen ? list.filter(listed => isNewPlugin(listed, plugins, seen)) : []
    if (added.length > 0) setNewIds(ids => [...ids, ...added.map(({ id }) => id)])
    markSeen()
  }, [list])

  return newIds
}
