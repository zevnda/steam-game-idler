import type { TranslationKey } from '@/i18n'
import type { ListedPlugin, PluginStats } from '@/shared/stores/pluginsStore'

export type PluginSortStyle =
  | 'nameAsc'
  | 'nameDesc'
  | 'installs'
  | 'rating'
  | 'newest'
  | 'oldest'
  | 'updated'
  | 'installed'
  | 'official'

export const PLUGIN_SORT_LABEL_KEYS: Record<PluginSortStyle, TranslationKey> = {
  nameAsc: 'common.sort.nameAsc',
  nameDesc: 'common.sort.nameDesc',
  installs: 'dashboard.plugins.sort.installs',
  rating: 'dashboard.plugins.sort.rating',
  newest: 'dashboard.plugins.sort.newest',
  oldest: 'dashboard.plugins.sort.oldest',
  updated: 'dashboard.plugins.sort.updated',
  installed: 'dashboard.plugins.installed',
  official: 'dashboard.plugins.official',
}

export const PLUGIN_SORT_STYLES = Object.keys(PLUGIN_SORT_LABEL_KEYS) as PluginSortStyle[]

// `locale` is the app's own language, for the same reason as in sortOwnedGames.ts. Ties, such as
// plugins nobody has rated yet, are in alphabetical order.
export const sortPlugins = (
  plugins: ListedPlugin[],
  style: PluginSortStyle,
  stats: Record<string, PluginStats>,
  locale: string,
) => {
  const byName = (a: ListedPlugin, b: ListedPlugin) => a.name.localeCompare(b.name, locale)
  const installs = ({ id }: ListedPlugin) => stats[id]?.installs ?? 0
  const rating = ({ id }: ListedPlugin) => stats[id]?.rating ?? 0
  const time = (date: string | null) => (date ? Date.parse(date) : 0)
  const compare: Record<PluginSortStyle, (a: ListedPlugin, b: ListedPlugin) => number> = {
    nameAsc: byName,
    nameDesc: (a, b) => byName(b, a),
    installs: (a, b) => installs(b) - installs(a),
    // The same stars from more people come first.
    rating: (a, b) =>
      rating(b) - rating(a) || (stats[b.id]?.ratings ?? 0) - (stats[a.id]?.ratings ?? 0),
    newest: (a, b) => time(b.added) - time(a.added),
    oldest: (a, b) => time(a.added) - time(b.added),
    updated: (a, b) => time(b.updated) - time(a.updated),
    // BrowsePlugins puts these first, since it groups the list whatever the order
    installed: byName,
    official: byName,
  }
  return [...plugins].sort((a, b) => compare[style](a, b) || byName(a, b))
}
