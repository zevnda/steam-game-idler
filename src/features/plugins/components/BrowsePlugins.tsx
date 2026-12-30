import type { ListedPlugin } from '@/shared/stores/pluginsStore'
import { useTranslation } from 'react-i18next'
import { usePluginUsername } from '../hooks/usePluginUsername'
import { loadPluginList } from '../utils/loadPluginList'
import { sortPlugins } from '../utils/sortPlugins'
import { sourceLinks } from '../utils/sourceLinks'
import { CreatePluginCard } from './CreatePluginCard'
import { OfficialBadge } from './OfficialBadge'
import { OpenPluginButton } from './OpenPluginButton'
import { PluginBadge } from './PluginBadge'
import { PluginIcon } from './PluginIcon'
import { PluginStatsLine } from './PluginStatsLine'
import { Button, Spinner, Typography } from '@heroui/react'
import { TierBadge } from '@/shared/components/TierBadge'
import { CheckIcon, CodeIcon, GithubIcon } from '@/shared/icons'
import { canOpenPlugin, pluginUpdateFor, usePluginsStore } from '@/shared/stores/pluginsStore'
import { useSortPreferencesStore } from '@/shared/stores/sortPreferencesStore'
import { openExternalLink } from '@/shared/utils/links'

interface BrowsePluginsProps {
  query: string
  newIds: string[]
  // The approved plugin being downloaded.
  downloading: string | null
  onDetails: (pluginId: string) => void
  onUpdate: (pluginId: string) => void
}

const matches = ({ name, originalName = '', author, description }: ListedPlugin, query: string) =>
  `${name} ${originalName} ${author} ${description}`
    .toLowerCase()
    .includes(query.trim().toLowerCase())

// The approved plugins. Each opens its details, which is where it's installed from. Only an update can be
// installed from here, since the user already knows the plugin.
export const BrowsePlugins = ({
  query,
  newIds,
  downloading,
  onDetails,
  onUpdate,
}: BrowsePluginsProps) => {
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
  const hasUpdate = (listed: ListedPlugin) => {
    const plugin = installedOf(listed)
    return Boolean(plugin && pluginUpdateFor(plugin, list))
  }
  // Ones to update come first, then new ones, and installed ones last, however the rest is sorted.
  // Sorting by installed or official puts those before the others.
  const groupOf = (listed: ListedPlugin) => {
    const isWanted =
      (sortStyle === 'installed' && isInstalled(listed)) ||
      (sortStyle === 'official' && listed.official)
    if (hasUpdate(listed)) return 0
    if (isWanted) return 1
    if (isInstalled(listed)) return 4
    return isNew(listed) ? 2 : 3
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
          const plugin = installedOf(listed)
          const isUpdatable = hasUpdate(listed)
          const canOpen = plugin && !isUpdatable && canOpenPlugin(plugin, username)
          return (
            <article
              key={listed.id}
              className='relative flex flex-col gap-3.5 rounded-2xl bg-surface p-4.5'
            >
              {(isUpdatable || isNew(listed)) && (
                <PluginBadge
                  className='absolute -top-2 right-4'
                  kind={isUpdatable ? 'update' : 'new'}
                />
              )}
              <div className='flex items-start gap-3.5'>
                <div className='relative shrink-0'>
                  <PluginIcon icon={listed.icon} iconUrl={listed.iconUrl} size={44} />
                  {plugin && (
                    <span
                      aria-label={t('dashboard.plugins.installed')}
                      className='absolute -right-1.5 -bottom-1.5 flex size-5 items-center justify-center rounded-full border-2 border-surface bg-success text-success-foreground'
                      role='img'
                      title={t('dashboard.plugins.installed')}
                    >
                      <CheckIcon fontSize={11} />
                    </span>
                  )}
                </div>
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
              {/* The space is filled around the text, not by it: stretched, it shows part of a fourth line */}
              <div className='flex-1'>
                <Typography className='line-clamp-3' color='muted' type='body-sm'>
                  {listed.description}
                </Typography>
              </div>
              <div className='flex flex-wrap justify-end gap-2'>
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
                  variant={canOpen || isUpdatable ? 'secondary' : undefined}
                  onPress={() => onDetails(listed.id)}
                >
                  {t('dashboard.plugins.view')}
                </Button>
                {canOpen && <OpenPluginButton plugin={plugin} />}
                {isUpdatable && (
                  <Button isPending={downloading === listed.id} onPress={() => onUpdate(listed.id)}>
                    {t('dashboard.plugins.updateTo', { version: listed.version })}
                  </Button>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
