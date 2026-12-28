import type { ListedPlugin } from '@/shared/stores/pluginsStore'
import { useTranslation } from 'react-i18next'
import { loadPluginList } from '../utils/loadPluginList'
import { sortPlugins } from '../utils/sortPlugins'
import { sourceLinks } from '../utils/sourceLinks'
import { CreatePluginCard } from './CreatePluginCard'
import { NewBadge } from './NewBadge'
import { OfficialBadge } from './OfficialBadge'
import { PluginIcon } from './PluginIcon'
import { PluginStatsLine } from './PluginStatsLine'
import { Button, Spinner, Typography } from '@heroui/react'
import { TierBadge } from '@/shared/components/TierBadge'
import { CheckIcon, CodeIcon, GithubIcon } from '@/shared/icons'
import { usePluginsStore } from '@/shared/stores/pluginsStore'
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
  const isInstalled = ({ id }: ListedPlugin) => installed.some(({ manifest }) => manifest.id === id)
  // New ones come first and installed ones last, however the rest is sorted. Unless it's by installed.
  const groupOf = (listed: ListedPlugin) => {
    if (isInstalled(listed)) return sortStyle === 'installed' ? 0 : 3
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
        {ordered.map(listed => (
          <article
            key={listed.id}
            className='relative flex flex-col gap-3.5 rounded-2xl bg-surface p-4.5'
          >
            {isNew(listed) && <NewBadge className='absolute -top-2 right-4' />}
            <div className='flex items-center gap-3.5'>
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
              </div>
            </div>
            <Typography className='line-clamp-3 flex-1' color='muted' type='body-sm'>
              {listed.description}
            </Typography>
            <PluginStatsLine pluginId={listed.id} />
            <div className='flex flex-wrap items-center gap-2'>
              {isInstalled(listed) && (
                <span className='flex items-center gap-1.5 text-sm text-muted'>
                  <CheckIcon className='text-success' fontSize={16} />
                  {t('dashboard.plugins.installed')}
                </span>
              )}
              <Button
                isIconOnly
                aria-label={t('dashboard.plugins.viewSource')}
                className='ml-auto'
                variant='secondary'
                onPress={() => openExternalLink(listed.source)}
              >
                {sourceLinks(listed.source).isGitHub ? (
                  <GithubIcon fontSize={18} />
                ) : (
                  <CodeIcon fontSize={18} />
                )}
              </Button>
              <Button onPress={() => onDetails(listed.id)}>{t('dashboard.plugins.view')}</Button>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
