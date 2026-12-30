import type { ListedPlugin } from '@/shared/stores/pluginsStore'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { sourceLinks } from '../utils/sourceLinks'
import { OfficialBadge } from './OfficialBadge'
import { PluginChangelog } from './PluginChangelog'
import { PluginIcon } from './PluginIcon'
import { PluginPermissions } from './PluginPermissions'
import { PluginRating } from './PluginRating'
import { PluginScreenshots } from './PluginScreenshots'
import { PluginStatsLine } from './PluginStatsLine'
import { Button, Typography } from '@heroui/react'
import { PageToolbar } from '@/shared/components/dashboard/PageToolbar'
import { TierBadge } from '@/shared/components/TierBadge'
import { ArrowLeftIcon, BugIcon, CodeIcon, GithubIcon } from '@/shared/icons'
import { openExternalLink } from '@/shared/utils/links'

// The header is tinted with the icon's colours, which the usual grey button can disappear into.
const HEADER_BUTTON =
  'border border-foreground/15 bg-background/65 backdrop-blur-sm hover:bg-background/90'

// The muted grey can disappear too.
const HEADER_TEXT = 'text-foreground/85'

const Section = ({ title, children }: { title?: string; children: ReactNode }) => (
  <section className='flex flex-col gap-3.5 rounded-2xl bg-surface p-5'>
    {title && <Typography weight='semibold'>{title}</Typography>}
    {children}
  </section>
)

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className='flex justify-between gap-4 text-sm'>
    <dt className='text-muted'>{label}</dt>
    <dd className='text-right'>{value}</dd>
  </div>
)

interface PluginDetailsProps {
  listed: ListedPlugin
  isInstalled: boolean
  action: ReactNode
  notice: ReactNode
  onBack: () => void
}

// Everything about one approved plugin. The only place to install one from, so that people have seen
// what it does and asks for first.
export const PluginDetails = ({
  listed,
  isInstalled,
  action,
  notice,
  onBack,
}: PluginDetailsProps) => {
  const { t, i18n } = useTranslation()
  const { source, isGitHub, issues } = sourceLinks(listed.source)
  const { icon } = listed

  return (
    <>
      <PageToolbar
        start={
          <Button variant='secondary' onPress={onBack}>
            <ArrowLeftIcon fontSize={18} />
            {t('dashboard.sidebar.nav.plugins')}
          </Button>
        }
      />
      {notice}
      <div className='page-content flex flex-1 flex-col gap-6 overflow-y-auto'>
        <header className='relative shrink-0 overflow-hidden rounded-3xl bg-surface p-7'>
          {/* The icon's own colours, blurred until only they are left. */}
          <div aria-hidden className='pointer-events-none absolute inset-0 opacity-30'>
            {'image' in icon ? (
              // eslint-disable-next-line @next/next/no-img-element -- a data: address, nothing to optimise
              <img
                alt=''
                className='absolute -top-1/2 left-0 h-[200%] w-3/5 object-cover blur-3xl'
                src={listed.iconUrl}
              />
            ) : (
              <span
                className='absolute -top-1/2 left-0 h-[200%] w-3/5 rounded-full blur-3xl'
                style={{ backgroundColor: icon.color }}
              />
            )}
          </div>
          <div className='relative flex flex-wrap items-center gap-x-6 gap-y-5'>
            <PluginIcon icon={icon} iconUrl={listed.iconUrl} size={92} />
            <div className='flex min-w-60 flex-1 flex-col gap-1.5'>
              <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
                <h2 className='text-3xl leading-tight font-black tracking-tight wrap-anywhere'>
                  {listed.name}
                </h2>
                {listed.official && <OfficialBadge size={26} />}
                {listed.pro && <TierBadge tier={listed.pro} />}
              </div>
              {listed.originalName && (
                <Typography className={HEADER_TEXT} type='body-sm' weight='semibold'>
                  {listed.originalName}
                </Typography>
              )}
              <Typography className={HEADER_TEXT} type='body-sm'>
                {t('dashboard.plugins.by', { author: listed.author })}
              </Typography>
              <PluginStatsLine className={HEADER_TEXT} pluginId={listed.id} />
            </div>
            <div className='flex flex-wrap items-center gap-2'>
              {issues && (
                <Button
                  className={HEADER_BUTTON}
                  variant='secondary'
                  onPress={() => openExternalLink(issues)}
                >
                  <BugIcon fontSize={18} />
                  {t('dashboard.plugins.reportProblem')}
                </Button>
              )}
              {source && (
                <Button
                  className={HEADER_BUTTON}
                  variant='secondary'
                  onPress={() => openExternalLink(source)}
                >
                  {isGitHub ? <GithubIcon fontSize={18} /> : <CodeIcon fontSize={18} />}
                  {t('dashboard.plugins.viewSource')}
                </Button>
              )}
              {action}
            </div>
          </div>
        </header>

        <PluginScreenshots urls={listed.screenshots} />

        <div className='grid items-start gap-4 lg:grid-cols-[3fr_2fr]'>
          <div className='flex min-w-0 flex-col gap-4'>
            <Section title={t('dashboard.plugins.about')}>
              <Typography>{listed.description}</Typography>
            </Section>
            {(listed.changes || listed.older.length > 0) && (
              <Section title={t('dashboard.plugins.whatsNew', { version: listed.version })}>
                <PluginChangelog listed={listed} />
              </Section>
            )}
          </div>
          <div className='flex min-w-0 flex-col gap-4'>
            {isInstalled && (
              <Section>
                <PluginRating pluginId={listed.id} />
              </Section>
            )}
            {listed.permissions.length > 0 ? (
              <Section title={t('dashboard.plugins.install.permissions')}>
                <PluginPermissions permissions={listed.permissions} />
              </Section>
            ) : (
              <Section>
                <Typography color='muted' type='body-sm'>
                  {t('dashboard.plugins.install.none')}
                </Typography>
              </Section>
            )}
            <Section>
              <dl className='flex flex-col gap-2.5'>
                <Fact label={t('dashboard.plugins.facts.version')} value={listed.version} />
                {listed.updated && (
                  <Fact
                    label={t('dashboard.plugins.facts.updated')}
                    value={new Date(listed.updated).toLocaleDateString(i18n.language, {
                      dateStyle: 'medium',
                    })}
                  />
                )}
                {listed.size !== null && (
                  <Fact
                    label={t('dashboard.plugins.facts.size')}
                    value={new Intl.NumberFormat(i18n.language, {
                      style: 'unit',
                      unit: listed.size < 1_000_000 ? 'kilobyte' : 'megabyte',
                      maximumFractionDigits: listed.size < 1_000_000 ? 0 : 1,
                    }).format(listed.size / (listed.size < 1_000_000 ? 1000 : 1_000_000))}
                  />
                )}
                {listed.minAppVersion && (
                  <Fact
                    label={t('dashboard.plugins.facts.needs')}
                    value={`SGI ${listed.minAppVersion}`}
                  />
                )}
              </dl>
            </Section>
          </div>
        </div>
      </div>
    </>
  )
}
