import type { Plugin } from '@/shared/stores/pluginsStore'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { SidebarItem } from './SidebarItem'
import { cn } from '@heroui/react'
import { useRouter } from 'next/router'
import { NewBadge } from '@/features/plugins/components/NewBadge'
import { PluginSymbol } from '@/features/plugins/components/PluginIcon'
import { ChevronDownIcon, PluginsIcon } from '@/shared/icons'
import {
  isNewPlugin,
  pluginHref,
  pluginInstanceFor,
  pluginUpdateFor,
  usePluginsStore,
} from '@/shared/stores/pluginsStore'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { useSidebarStore } from '@/shared/stores/sidebarStore'

interface SidebarPluginProps {
  plugin: Plugin
  username: string | null
  collapsed: boolean
}

const SidebarCount = ({ count }: { count: number }) => (
  <span className='ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-surface-tertiary px-1.5 text-xs text-foreground tabular-nums'>
    {count > 99 ? '99+' : count}
  </span>
)

const SidebarPlugin = ({ plugin, username, collapsed }: SidebarPluginProps) => {
  const router = useRouter()
  const { manifest, iconUrl } = plugin
  const instance = pluginInstanceFor(plugin, username)
  const lastPage = usePluginsStore(state => state.lastPages[manifest.id])
  // SidebarItem takes an icon component. Made once per icon, since a new one every render would
  // remount it.
  const Icon = useMemo(() => {
    const Symbol = ({ fontSize = 18, className }: { fontSize?: number; className?: string }) => (
      <span className={cn('flex', className)}>
        <PluginSymbol icon={manifest.icon} iconUrl={iconUrl} size={fontSize} />
      </span>
    )
    return Symbol
  }, [manifest.icon, iconUrl])

  return (
    <SidebarItem
      nested
      active={router.pathname === '/dashboard/plugin' && router.query.id === manifest.id}
      badge={instance && instance.badge > 0 ? <SidebarCount count={instance.badge} /> : undefined}
      collapsed={collapsed}
      href={pluginHref(manifest.id, lastPage)}
      icon={Icon}
      label={manifest.name}
      running={instance?.running}
    />
  )
}

// The Plugins page, with each plugin that has pages of its own under it. One that only runs in the
// background has nothing to open, so it's only on the Plugins page. The arrow folds them away, and the
// Plugins item then stands in for whichever of them is open or has something new.
export const SidebarPlugins = ({ collapsed }: { collapsed: boolean }) => {
  const { t } = useTranslation()
  const router = useRouter()
  const plugins = usePluginsStore(state => state.plugins)
  const account = useSessionStore(state => state.account)
  const isHidden = useSidebarStore(state => state.pluginsHidden)
  const togglePlugins = useSidebarStore(state => state.togglePlugins)
  const username = account?.mode === 'agent' ? account.username : null
  const updates = usePluginsStore(
    state => state.plugins.filter(plugin => pluginUpdateFor(plugin, state.list)).length,
  )
  const hasNew = usePluginsStore(
    state => state.list?.some(listed => isNewPlugin(listed, state.plugins, state.seen)) ?? false,
  )
  const nested = plugins.filter(
    plugin =>
      plugin.enabled && plugin.manifest.pages.length > 0 && pluginInstanceFor(plugin, username),
  )
  const isFolded = isHidden && nested.length > 0
  const instances = nested.map(plugin => pluginInstanceFor(plugin, username))
  const unseen = instances.reduce((total, instance) => total + (instance?.badge ?? 0), 0)
  const count = (isFolded && unseen) || updates
  // Updates come first, as there's only room for one of them.
  const showsNew = hasNew && count === 0 && account?.mode === 'agent'
  const hasArrow = nested.length > 0 && !collapsed

  return (
    <div className='flex flex-col gap-1'>
      <div className='relative flex flex-col'>
        <SidebarItem
          active={isFolded && router.pathname === '/dashboard/plugin' ? true : undefined}
          badge={
            count > 0 || showsNew ? (
              <span className={cn('ml-auto flex', hasArrow && 'mr-6')}>
                {showsNew ? <NewBadge /> : <SidebarCount count={count} />}
              </span>
            ) : undefined
          }
          collapsed={collapsed}
          collapsedNote={showsNew ? t('dashboard.plugins.new') : undefined}
          href='/dashboard/plugins'
          icon={PluginsIcon}
          label={t('dashboard.sidebar.nav.plugins')}
        />
        {/* Beside the link rather than in it, since a button can't be inside one. */}
        {hasArrow && (
          <button
            aria-expanded={!isHidden}
            aria-label='Show installed plugins'
            className='absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded-md p-1 text-muted outline-none transition-colors hover:bg-surface-tertiary hover:text-foreground focus-visible:ring-2 focus-visible:ring-focus'
            type='button'
            onClick={togglePlugins}
          >
            <ChevronDownIcon
              className={cn('transition-transform duration-200', isHidden && '-rotate-90')}
              fontSize={16}
            />
          </button>
        )}
      </div>
      {!isFolded &&
        nested.map(plugin => (
          <SidebarPlugin
            key={plugin.manifest.id}
            collapsed={collapsed}
            plugin={plugin}
            username={username}
          />
        ))}
    </div>
  )
}
