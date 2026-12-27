import { create } from 'zustand'
import { compareVersions, parseVersion } from '@/shared/utils/versionPolicy'

// Mirrors src-tauri/src/plugins/ (manifest.rs, host.rs), serde `rename_all = "camelCase"`.
export interface PluginPage {
  id: string
  title: string
  file: string
}

interface PluginSettingBase {
  key: string
  title: string
  description: string | null
}

export type PluginSetting = PluginSettingBase &
  (
    | { type: 'switch'; default: boolean }
    | { type: 'text'; default: string }
    | { type: 'number'; default: number; min: number | null; max: number | null }
    | { type: 'select'; default: string; options: { value: string; label: string }[] }
  )

// What the app shows of a plugin in another language. Anything missing stays as it is.
export interface PluginTranslation {
  description: string | null
  pages: Record<string, string>
  settings: Record<
    string,
    { title: string | null; description: string | null; options: Record<string, string> }
  >
}

export interface PluginManifest {
  id: string
  name: string
  version: string
  author: string
  description: string
  source: string | null
  scope: 'account' | 'app'
  icon: { symbol: string; color: string } | { image: string }
  background: string | null
  pages: PluginPage[]
  settings: PluginSetting[]
  settingsPage: string | null
  // By language code.
  translations: Record<string, PluginTranslation>
}

export interface PluginPermission {
  permission: string
  risk: 'normal' | 'risky' | 'dangerous'
  new: boolean
}

export interface PluginInstance {
  // The agent-mode username it's running for, null for an app-wide plugin.
  account: string | null
  // Why its background script stopped by itself, if it did.
  problem: string | null
  badge: number
  running: boolean
  status: string | null
}

export interface Plugin {
  manifest: PluginManifest
  iconUrl: string
  signed: boolean
  enabled: boolean
  // Turned off for everyone by the project owner.
  revoked: { malicious: boolean } | null
  // While it's being developed: the folder it's loaded from, and what's wrong with the last change.
  folder: string | null
  folderProblem: string | null
  // Different each time it's installed.
  revision: number
  permissions: PluginPermission[]
  instances: PluginInstance[]
}

// An approved plugin. Mirrors `Listed` in src-tauri/src/plugins/catalog.rs.
export interface ListedPlugin {
  id: string
  name: string
  author: string
  description: string
  changes: string | null
  version: string
  minAppVersion: string | null
  // Whether this version of the app is new enough for it.
  supported: boolean
  permissions: Pick<PluginPermission, 'permission' | 'risk'>[]
  icon: PluginManifest['icon']
  iconUrl: string
  official: boolean
  source: string
  screenshots: string[]
  // When it was first published, and this version.
  added: string | null
  updated: string | null
  size: number | null
  translations: Record<string, PluginTranslation>
}

export interface PluginStats {
  installs: number
  // The average of 1 to 5 stars, null until there are a few of them.
  rating: number | null
  ratings: number
}

const ORDER_STORAGE_KEY = 'pluginOrder'
const RATINGS_STORAGE_KEY = 'pluginRatings'

const readSaved = <T>(key: string, fallback: T) => {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback
  } catch {
    return fallback
  }
}

// In the user's own order, with anything they haven't moved at the end.
const inOrder = (plugins: Plugin[], order: string[]) => {
  const place = ({ manifest }: Plugin) => {
    const index = order.indexOf(manifest.id)
    return index < 0 ? order.length : index
  }
  return [...plugins].sort((a, b) => place(a) - place(b))
}

interface PluginsStore {
  plugins: Plugin[]
  // False until the first read, when an empty `plugins` doesn't mean there are none.
  loaded: boolean
  // The tab last open in each plugin, by plugin id, for going back to it. Until the app closes.
  lastPages: Record<string, string>
  // The approved plugins, null until they've been loaded. Kept if a later refresh fails.
  list: ListedPlugin[] | null
  listFailed: boolean
  // By plugin id, empty until loaded.
  stats: Record<string, PluginStats>
  // The stars this user gave, by plugin id.
  ratings: Record<string, number>
  setPlugins: (plugins: Plugin[]) => void
  // Takes every plugin's id, in the order they should be in.
  reorder: (order: string[]) => void
  setStats: (stats: Record<string, PluginStats>) => void
  setRating: (pluginId: string, stars: number) => void
  setLastPage: (pluginId: string, page: string) => void
  setList: (list: ListedPlugin[]) => void
  setListFailed: () => void
  setInstance: (
    pluginId: string,
    account: string | null,
    state: Pick<PluginInstance, 'badge' | 'running' | 'status'>,
  ) => void
}

// Not keyed per account like the other stores: what's installed is the same for everyone, and each
// plugin's `instances` says which accounts it's running for. Kept current by `usePluginsSync`.
export const usePluginsStore = create<PluginsStore>(set => ({
  plugins: [],
  loaded: false,
  lastPages: {},
  list: null,
  listFailed: false,
  stats: {},
  ratings: {},
  setPlugins: plugins =>
    set({
      plugins: inOrder(plugins, readSaved<string[]>(ORDER_STORAGE_KEY, [])),
      ratings: readSaved(RATINGS_STORAGE_KEY, {}),
      loaded: true,
    }),
  reorder: order => {
    localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(order))
    set(({ plugins }) => ({ plugins: inOrder(plugins, order) }))
  },
  setStats: stats => set({ stats }),
  setRating: (pluginId, stars) =>
    set(state => {
      const ratings = { ...state.ratings, [pluginId]: stars }
      localStorage.setItem(RATINGS_STORAGE_KEY, JSON.stringify(ratings))
      return { ratings }
    }),
  setLastPage: (pluginId, page) =>
    set(({ lastPages }) => ({ lastPages: { ...lastPages, [pluginId]: page } })),
  setList: list => set({ list, listFailed: false }),
  setListFailed: () => set({ listFailed: true }),
  setInstance: (pluginId, account, state) =>
    set(({ plugins }) => ({
      plugins: plugins.map(plugin =>
        plugin.manifest.id === pluginId
          ? {
              ...plugin,
              instances: plugin.instances.map(instance =>
                instance.account === account ? { ...instance, ...state } : instance,
              ),
            }
          : plugin,
      ),
    })),
}))

// The newer version of an installed plugin, if there is one and it works on this version of the app.
export const pluginUpdateFor = ({ manifest }: Plugin, list: ListedPlugin[] | null) =>
  list?.find(({ id, version, supported }) => {
    const [listed, installed] = [parseVersion(version), parseVersion(manifest.version)]
    return (
      id === manifest.id &&
      supported &&
      listed &&
      installed &&
      compareVersions(listed, installed) > 0
    )
  })

export const hasPluginSettings = ({ manifest }: Plugin) =>
  manifest.settings.length > 0 || manifest.settingsPage !== null

// The copy that belongs to the account being viewed. An app-wide plugin has one for everybody.
export const pluginInstanceFor = (plugin: Plugin, username: string | null) =>
  plugin.instances.find(instance => instance.account === null || instance.account === username)

export const pluginHref = (pluginId: string, page?: string) =>
  `/dashboard/plugin?id=${pluginId}${page ? `&page=${page}` : ''}`
