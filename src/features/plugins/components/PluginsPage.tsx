import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useInstallPlugin } from '../hooks/useInstallPlugin'
import { useNewPlugins } from '../hooks/useNewPlugins'
import { loadPluginList } from '../utils/loadPluginList'
import { loadPluginStats } from '../utils/pluginStats'
import { PLUGIN_SORT_LABEL_KEYS, PLUGIN_SORT_STYLES } from '../utils/sortPlugins'
import { BrowsePlugins } from './BrowsePlugins'
import { InstalledPlugins } from './InstalledPlugins'
import { InstallPluginDialog } from './InstallPluginDialog'
import { PluginAction } from './PluginAction'
import { PluginDetails } from './PluginDetails'
import { PluginsEmptyBanner } from './PluginsEmptyBanner'
import { RemoveAllPlugins } from './RemoveAllPlugins'
import {
  Alert,
  Button,
  InputGroup,
  Tab,
  TabIndicator,
  TabList,
  TabListContainer,
  TabPanel,
  TabsRoot,
  toast,
} from '@heroui/react'
import { useRouter } from 'next/router'
import { PageBody } from '@/shared/components/dashboard/PageBody'
import { CountChip, PageToolbar } from '@/shared/components/dashboard/PageToolbar'
import { GameSortSelect } from '@/shared/components/GameSortSelect'
import { FolderIcon, PlusIcon, RefreshIcon, SearchIcon, XIcon } from '@/shared/icons'
import { useAddAccountModalStore } from '@/shared/stores/addAccountModalStore'
import { pluginUpdateFor, usePluginsStore } from '@/shared/stores/pluginsStore'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { useSortPreferencesStore } from '@/shared/stores/sortPreferencesStore'
import { switchViewWithTransition } from '@/shared/utils/pageTransition'

type PluginsTab = 'browse' | 'installed'

// The approved plugins and the installed ones. The tab isn't remembered: opening the page always
// starts at what's available.
export const PluginsPage = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const account = useSessionStore(state => state.account)
  const openAddAccount = useAddAccountModalStore(state => state.open)
  const plugins = usePluginsStore(state => state.plugins)
  const list = usePluginsStore(state => state.list)
  const { inspection, downloading, installFile, installFolder, installListed, closeInspection } =
    useInstallPlugin()
  const newIds = useNewPlugins()
  const sortStyle = useSortPreferencesStore(state => state.plugins)
  const setSortPreference = useSortPreferencesStore(state => state.setSortPreference)
  const [activeTab, setActiveTab] = useState<PluginsTab>('browse')
  const [query, setQuery] = useState('')
  const [detailsId, setDetailsId] = useState<string | null>(null)
  const [isChecking, setIsChecking] = useState(false)

  useEffect(() => {
    if (!account) router.replace('/')
  }, [account, router])

  useEffect(() => {
    void loadPluginList(false)
    void loadPluginStats()
  }, [])

  if (!account) return null

  const details = list?.find(({ id }) => id === detailsId)
  const showDetails = (id: string | null) =>
    switchViewWithTransition('tabs', () => setDetailsId(id))

  const installed = plugins.find(({ manifest }) => manifest.id === detailsId)

  const refresh = async () => {
    setIsChecking(true)
    const worked = await loadPluginList(true)
    setIsChecking(false)
    if (!worked) toast.danger(t('dashboard.plugins.listFailed'))
    return worked
  }

  const checkForUpdates = async () => {
    const worked = await refresh()
    const { plugins: current, list: latest } = usePluginsStore.getState()
    if (worked && !current.some(plugin => pluginUpdateFor(plugin, latest))) {
      toast.info(t('toast.checkUpdate.none'))
    }
  }

  // Also above a plugin's details: that's where it's installed, and it would do nothing
  const agentOnlyNote = account.mode === 'local' && (
    <div className='page-notice'>
      <Alert className='items-center' status='warning'>
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>{t('dashboard.plugins.agentOnly')}</Alert.Title>
        </Alert.Content>
        <Button className='shrink-0' size='sm' onPress={openAddAccount}>
          {t('auth.landing.agentButton')}
        </Button>
      </Alert>
    </div>
  )

  return (
    <div className='flex h-full flex-col'>
      <PageBody>
        {details ? (
          <PluginDetails
            notice={agentOnlyNote}
            action={
              <PluginAction
                installed={installed}
                isDownloading={downloading === details.id}
                listed={details}
                onInstall={() => installListed(details.id)}
              />
            }
            isInstalled={Boolean(installed)}
            listed={details}
            onBack={() => showDetails(null)}
          />
        ) : (
          <TabsRoot
            className='tabs-transition-area flex min-h-0 flex-1 flex-col'
            selectedKey={activeTab}
            onSelectionChange={key =>
              switchViewWithTransition('tabs', () => setActiveTab(key as PluginsTab))
            }
          >
            <PageToolbar
              center={
                activeTab === 'browse' && (
                  <InputGroup className='w-full max-w-72 rounded-full'>
                    <InputGroup.Prefix>
                      <SearchIcon className='text-muted' fontSize={16} />
                    </InputGroup.Prefix>
                    <InputGroup.Input
                      // Otherwise it keeps its own width, and pushes the clear button out.
                      className='min-w-0'
                      placeholder={t('common.search.placeholder')}
                      value={query}
                      onChange={event => setQuery(event.target.value)}
                    />
                    {query && (
                      <InputGroup.Suffix>
                        <button
                          aria-label={t('common.actions.clear')}
                          className='cursor-pointer rounded-full p-1 text-muted hover:bg-foreground/10 hover:text-foreground'
                          type='button'
                          onClick={() => setQuery('')}
                        >
                          <XIcon fontSize={14} />
                        </button>
                      </InputGroup.Suffix>
                    )}
                  </InputGroup>
                )
              }
              start={
                <TabListContainer className='shrink-0'>
                  <TabList>
                    <Tab className='gap-2 whitespace-nowrap' id='browse'>
                      {t('dashboard.plugins.browse')}
                      <TabIndicator />
                    </Tab>
                    <Tab className='gap-2 whitespace-nowrap' id='installed'>
                      {t('dashboard.plugins.installed')}
                      <CountChip count={plugins.length} />
                      <TabIndicator />
                    </Tab>
                  </TabList>
                </TabListContainer>
              }
            >
              {activeTab === 'browse' ? (
                <>
                  <GameSortSelect
                    ariaLabel={t('dashboard.inventoryManager.sort.label')}
                    isDisabled={!list}
                    options={PLUGIN_SORT_STYLES.map(style => ({
                      id: style,
                      label: t(PLUGIN_SORT_LABEL_KEYS[style]),
                    }))}
                    value={sortStyle}
                    onChange={style => setSortPreference('plugins', style)}
                  />
                  {/* Without a list there's a "Try again" in its place. */}
                  {list && (
                    <Button
                      isIconOnly
                      aria-label={t('common.actions.refresh')}
                      isPending={isChecking}
                      variant='secondary'
                      onPress={refresh}
                    >
                      <RefreshIcon fontSize={18} />
                    </Button>
                  )}
                </>
              ) : (
                <>
                  {plugins.length > 0 && <RemoveAllPlugins />}
                  <Button variant='secondary' onPress={installFile}>
                    <PlusIcon fontSize={18} />
                    {t('dashboard.plugins.installFile')}
                  </Button>
                  {/* For people making plugins, so it's not in the app anyone else gets. */}
                  {process.env.NODE_ENV === 'development' && (
                    <Button variant='secondary' onPress={installFolder}>
                      <FolderIcon fontSize={18} />
                      {t('dashboard.plugins.loadFolder')}
                    </Button>
                  )}
                  {plugins.length > 0 && (
                    <Button isPending={isChecking} variant='secondary' onPress={checkForUpdates}>
                      <RefreshIcon fontSize={18} />
                      {t('menu.update')}
                    </Button>
                  )}
                </>
              )}
            </PageToolbar>
            {agentOnlyNote}
            <TabPanel className='flex min-h-0 flex-1 flex-col p-0' id='browse'>
              <BrowsePlugins
                downloading={downloading}
                newIds={newIds}
                query={query}
                onDetails={showDetails}
                onUpdate={installListed}
              />
            </TabPanel>
            <TabPanel className='flex min-h-0 flex-1 flex-col p-0' id='installed'>
              {plugins.length > 0 ? (
                <InstalledPlugins
                  downloading={downloading}
                  username={account.mode === 'agent' ? account.username : null}
                  onDetails={showDetails}
                  onUpdate={installListed}
                />
              ) : (
                <PluginsEmptyBanner
                  onBrowse={() => switchViewWithTransition('tabs', () => setActiveTab('browse'))}
                />
              )}
            </TabPanel>
          </TabsRoot>
        )}
      </PageBody>
      {inspection && <InstallPluginDialog inspection={inspection} onClose={closeInspection} />}
    </div>
  )
}
