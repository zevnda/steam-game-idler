import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { PluginFrame } from './PluginFrame'
import { PluginIcon } from './PluginIcon'
import { PluginSettings } from './PluginSettings'
import {
  cn,
  Tab,
  TabIndicator,
  TabList,
  TabListContainer,
  TabsRoot,
  Typography,
} from '@heroui/react'
import { useRouter } from 'next/router'
import {
  hasPluginSettings,
  pluginHref,
  pluginInstanceFor,
  usePluginsStore,
} from '@/shared/stores/pluginsStore'
import { useSessionStore } from '@/shared/stores/sessionStore'

const SETTINGS_PAGE = 'settings'

// One plugin's pages, under a bar the app draws itself: whose page this is stays clear whatever the
// plugin shows, and moving around works the same in all of them. `?id=` and `?page=` say which.
export const PluginPage = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const account = useSessionStore(state => state.account)
  const username = account?.mode === 'agent' ? account.username : null
  const plugin = usePluginsStore(state =>
    state.plugins.find(({ manifest }) => manifest.id === router.query.id),
  )
  const loaded = usePluginsStore(state => state.loaded)
  const instance = plugin && pluginInstanceFor(plugin, username)

  // Turned off or removed while open, or it doesn't run for the account just switched to.
  useEffect(() => {
    if (!account) router.replace('/')
    else if (router.isReady && loaded && !instance) router.replace('/dashboard/plugins')
  }, [account, instance, loaded, router])

  const { page } = router.query
  const pluginId = plugin?.manifest.id
  useEffect(() => {
    if (pluginId && typeof page === 'string') {
      usePluginsStore.getState().setLastPage(pluginId, page)
    }
  }, [pluginId, page])

  if (!plugin || !instance) return null

  const { manifest } = plugin
  const tabs = [
    ...manifest.pages.map(({ id, title }) => ({ id, title })),
    ...(hasPluginSettings(plugin)
      ? [{ id: SETTINGS_PAGE, title: t('common.actions.settings') }]
      : []),
  ]
  const selected = tabs.find(tab => tab.id === page)?.id ?? tabs[0]?.id
  const file =
    selected === SETTINGS_PAGE
      ? manifest.settingsPage
      : manifest.pages.find(page => page.id === selected)?.file

  return (
    <div className='flex h-full flex-col'>
      <div className='flex min-h-17 shrink-0 flex-wrap items-center gap-4 border-b border-border px-6 py-3.5'>
        <div className='flex min-w-0 items-center gap-3'>
          <PluginIcon icon={manifest.icon} iconUrl={plugin.iconUrl} size={30} />
          <h1 className='truncate text-lg font-bold'>{manifest.name}</h1>
        </div>
        {tabs.length > 1 && (
          <TabsRoot
            selectedKey={selected}
            onSelectionChange={key => router.replace(pluginHref(manifest.id, String(key)))}
          >
            <TabListContainer className='shrink-0'>
              <TabList>
                {tabs.map(tab => (
                  <Tab key={tab.id} className='whitespace-nowrap' id={tab.id}>
                    {tab.title}
                    <TabIndicator />
                  </Tab>
                ))}
              </TabList>
            </TabListContainer>
          </TabsRoot>
        )}
      </div>

      {instance.problem && (
        <Typography className='px-6 pt-4 text-danger' type='body-sm'>
          {t('dashboard.plugins.stopped', { reason: instance.problem })}
        </Typography>
      )}

      {/* A plugin's own page scrolls inside its frame. Making this scrollable too would keep an empty
          strip beside it for a scrollbar (globals.css's `scrollbar-gutter`). */}
      <div className={cn('min-h-0 flex-1', file ? 'overflow-hidden' : 'overflow-y-auto')}>
        {file ? (
          // A new frame for each page, account and install, so nothing carries over between them.
          <PluginFrame
            key={`${manifest.id}/${file}/${instance.account}/${plugin.revision}`}
            account={instance.account}
            file={file}
            plugin={plugin}
          />
        ) : (
          <div className='mx-auto w-full max-w-4xl px-10 py-8'>
            <PluginSettings
              key={`${manifest.id}/${instance.account}`}
              account={instance.account}
              plugin={plugin}
            />
          </div>
        )}
      </div>
    </div>
  )
}
