import type { ProTier } from '@/shared/utils/subscriptionAccess'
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
  name: string | null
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
  // The developer's own, while `name` is a translation of it (see translateManifest.ts)
  originalName?: string
  version: string
  author: string
  description: string
  source: string | null
  scope: 'account' | 'app'
  // The PRO plan it needs, null for one that's for everyone.
  pro: ProTier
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
  originalName?: string
  author: string
  description: string
  changes: string | null
  // The last few versions before this one, and where the rest is if there's more.
  older: { version: string; changes: string }[]
  changelog: string | null
  version: string
  minAppVersion: string | null
  // Whether this version of the app is new enough for it.
  supported: boolean
  pro: ProTier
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
const SEEN_STORAGE_KEY = 'pluginsSeen'
const AUTO_UPDATES_STORAGE_KEY = 'pluginAutoUpdates'
const NEW_FOR_MS = 30 * 24 * 60 * 60 * 1000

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
  // The ids of the approved plugins there have been when the Plugins page was opened, null before the
  // first time.
  seen: string[] | null
  // Whether updates that need no new permissions install themselves.
  autoUpdates: boolean
  setAutoUpdates: (autoUpdates: boolean) => void
  markSeen: () => void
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
  seen: null,
  autoUpdates: true,
  setAutoUpdates: autoUpdates => {
    localStorage.setItem(AUTO_UPDATES_STORAGE_KEY, JSON.stringify(autoUpdates))
    set({ autoUpdates })
  },
  markSeen: () =>
    set(({ list, seen }) => {
      // One this version of SGI is too old for doesn't count, so it's new again after an update.
      const supported = (list ?? []).filter(listed => listed.supported).map(({ id }) => id)
      const all = [...new Set([...(seen ?? []), ...supported])]
      localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(all))
      return { seen: all }
    }),
  setPlugins: plugins =>
    set({
      plugins: inOrder(plugins, readSaved<string[]>(ORDER_STORAGE_KEY, [])),
      ratings: readSaved(RATINGS_STORAGE_KEY, {}),
      autoUpdates: readSaved(AUTO_UPDATES_STORAGE_KEY, true),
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
  setList: list =>
    set({ list, listFailed: false, seen: readSaved<string[] | null>(SEEN_STORAGE_KEY, null) }),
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

// Whether the user hasn't come across an approved plugin yet. Not for ever, so somebody who has been
// away for months doesn't come back to a page full of new ones.
export const isNewPlugin = (
  { id, added, supported }: ListedPlugin,
  installed: Plugin[],
  seen: string[] | null,
) =>
  supported &&
  !seen?.includes(id) &&
  !installed.some(({ manifest }) => manifest.id === id) &&
  (added === null || Date.now() - Date.parse(added) < NEW_FOR_MS)

export const hasPluginSettings = ({ manifest }: Plugin) =>
  manifest.settings.length > 0 || manifest.settingsPage !== null

// The copy that belongs to the account being viewed. An app-wide plugin has one for everybody.
export const pluginInstanceFor = (plugin: Plugin, username: string | null) =>
  plugin.instances.find(instance => instance.account === null || instance.account === username)

// It only has a page to open while it's running for the account being viewed.
export const canOpenPlugin = (plugin: Plugin, username: string | null) =>
  plugin.enabled && plugin.manifest.pages.length > 0 && Boolean(pluginInstanceFor(plugin, username))

export const pluginHref = (pluginId: string, page?: string) =>
  `/dashboard/plugin?id=${pluginId}${page ? `&page=${page}` : ''}`
