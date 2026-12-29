import type { ListedPlugin } from '@/shared/stores/pluginsStore'
import { useTranslation } from 'react-i18next'
import { usePluginUsername } from '../hooks/usePluginUsername'
import { loadPluginList } from '../utils/loadPluginList'
import { sortPlugins } from '../utils/sortPlugins'
import { sourceLinks } from '../utils/sourceLinks'
import { CreatePluginCard } from './CreatePluginCard'
import { NewBadge } from './NewBadge'
import { OfficialBadge } from './OfficialBadge'
import { OpenPluginButton } from './OpenPluginButton'
import { PluginIcon } from './PluginIcon'
import { PluginStatsLine } from './PluginStatsLine'
import { Button, Spinner, Typography } from '@heroui/react'
import { TierBadge } from '@/shared/components/TierBadge'
import { CheckIcon, CodeIcon, GithubIcon } from '@/shared/icons'
import { canOpenPlugin, usePluginsStore } from '@/shared/stores/pluginsStore'
import { useSortPreferencesStore } from '@/shared/stores/sortPreferencesStore'
import { openExternalLink } from '@/shared/utils/links'

interface BrowsePluginsProps {
  query: string
  newIds: string[]
  onDetails: (pluginId: string) => void
}

const matches = ({ name, author, description }: ListedPlugin, query: string) =>
  `${name} ${author} ${description}`.toLowerCase().includes(query.trim().toLowerCase())

// The approved plugins. Each opens its details, which is where it's installed from.
export const BrowsePlugins = ({ query, newIds, onDetails }: BrowsePluginsProps) => {
  const { t, i18n } = useTranslation()
  const list = usePluginsStore(state => state.list)
  const stats = usePluginsStore(state => state.stats)
  const sortStyle = useSortPreferencesStore(state => state.plugins)
  const installed = usePluginsStore(state => state.plugins)
  const username = usePluginUsername()
  const listFailed = usePluginsStore(state => state.listFailed)

  if (!list) {
    return (
      <div className='flex flex-1 flex-col items-center justify-center gap-4 p-8'>
        {listFailed ? (
          <>
            <Typography>{t('dashboard.plugins.listFailed')}</Typography>
            <Button variant='secondary' onPress={() => loadPluginList(true)}>
              {t('common.actions.tryAgain')}
            </Button>
          </>
        ) : (
          <Spinner />
        )}
      </div>
    )
  }

  const shown = sortPlugins(
    list.filter(listed => matches(listed, query)),
    sortStyle,
    stats,
    i18n.language,
  )
  const isNew = ({ id }: ListedPlugin) => newIds.includes(id)
  const installedOf = ({ id }: ListedPlugin) => installed.find(({ manifest }) => manifest.id === id)
  const isInstalled = (listed: ListedPlugin) => Boolean(installedOf(listed))
  const openable = (listed: ListedPlugin) => {
    const plugin = installedOf(listed)
    return plugin && canOpenPlugin(plugin, username) ? plugin : null
  }
  // New ones come first and installed ones last, however the rest is sorted. Sorting by installed or
  // official puts those before everything else.
  const groupOf = (listed: ListedPlugin) => {
    const isWanted =
      (sortStyle === 'installed' && isInstalled(listed)) ||
      (sortStyle === 'official' && listed.official)
    if (isWanted) return 0
    if (isInstalled(listed)) return 3
    return isNew(listed) ? 1 : 2
  }
  const ordered = [...shown].sort((a, b) => groupOf(a) - groupOf(b))
  return (
    <div className='page-content flex flex-1 flex-col gap-5 overflow-y-auto'>
      {shown.length === 0 && (
        <Typography className='py-12 text-center' color='muted'>
          {t('common.search.noResults')}
        </Typography>
      )}
      {/* Every row is as tall as a card with everything on it, so the cards are always one size. */}
      <div className='grid auto-rows-[minmax(15.625rem,1fr)] grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4'>
        {!query.trim() && <CreatePluginCard />}
        {ordered.map(listed => {
          const plugin = openable(listed)
          return (
            <article
              key={listed.id}
              className='relative flex flex-col gap-3.5 rounded-2xl bg-surface p-4.5'
            >
              {isNew(listed) && <NewBadge className='absolute -top-2 right-4' />}
              <div className='flex items-start gap-3.5'>
                <PluginIcon icon={listed.icon} iconUrl={listed.iconUrl} size={44} />
                <div className='min-w-0'>
                  <div className='flex items-center gap-2'>
                    <Typography truncate weight='semibold'>
                      {listed.name}
                    </Typography>
                    {listed.official && <OfficialBadge />}
                  </div>
                  <div className='flex items-center gap-2'>
                    <Typography truncate color='muted' type='body-xs'>
                      {t('dashboard.plugins.by', { author: listed.author })}
                    </Typography>
                    {listed.pro && <TierBadge className='shrink-0' tier={listed.pro} />}
                  </div>
                  <div className='mt-1'>
                    <PluginStatsLine pluginId={listed.id} />
                  </div>
                </div>
              </div>
              <Typography className='line-clamp-3 flex-1' color='muted' type='body-sm'>
                {listed.description}
              </Typography>
              <div className='flex items-center gap-2'>
                {isInstalled(listed) && (
                  <span
                    className='flex min-w-0 shrink-999 items-center gap-1.5 text-sm text-muted'
                    title={t('dashboard.plugins.installed')}
                  >
                    <CheckIcon className='text-success' fontSize={16} />
                    <span className='truncate'>{t('dashboard.plugins.installed')}</span>
                  </span>
                )}
                {/* The word beside it gives way first, then these take two lines */}
                <div className='ml-auto flex flex-wrap justify-end gap-2'>
                  <Button
                    isIconOnly
                    aria-label={t('dashboard.plugins.viewSource')}
                    variant='secondary'
                    onPress={() => openExternalLink(listed.source)}
                  >
                    {sourceLinks(listed.source).isGitHub ? (
                      <GithubIcon fontSize={18} />
                    ) : (
                      <CodeIcon fontSize={18} />
                    )}
                  </Button>
                  <Button
                    variant={plugin ? 'secondary' : undefined}
                    onPress={() => onDetails(listed.id)}
                  >
                    {t('dashboard.plugins.view')}
                  </Button>
                  {plugin && <OpenPluginButton plugin={plugin} />}
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
