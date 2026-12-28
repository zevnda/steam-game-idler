import type { ListedPlugin } from '@/shared/stores/pluginsStore'
import { translateDescription } from './translateManifest'
import i18n from '@/i18n'
import { usePluginsStore } from '@/shared/stores/pluginsStore'
import { invoke } from '@/shared/utils/invoke'

// Reads the approved plugins into `pluginsStore`. The backend keeps its own copy for a while, so
// this is cheap to call without `refresh`, and it logs its own failures. Resolves to whether it
// worked.
export async function loadPluginList(refresh: boolean) {
  const { setList, setListFailed } = usePluginsStore.getState()
  try {
    const list = await invoke<ListedPlugin[]>('get_plugin_list', { refresh })
    setList(list.map(listed => translateDescription(listed, i18n.language)))
    return true
  } catch {
    setListFailed()
    return false
  }
}
