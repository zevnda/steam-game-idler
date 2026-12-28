import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { PluginIcon } from './PluginIcon'
import { Button } from '@heroui/react'
import {
  PageBanner,
  PageBannerArea,
  PageBannerPreview,
} from '@/shared/components/dashboard/PageBanner'
import { ToggleSwitch } from '@/shared/components/ToggleSwitch'
import { PluginsIcon } from '@/shared/icons'
import { usePluginsStore } from '@/shared/stores/pluginsStore'

const PREVIEW_COUNT = 3

// A few real plugins as they'd look once installed.
const PluginsPreview = () => {
  const { t } = useTranslation()
  const list = usePluginsStore(state => state.list)
  if (!list?.length) return null
  const shown = list.slice(0, PREVIEW_COUNT)

  return (
    <PageBannerPreview count={shown.length} title={t('dashboard.sidebar.nav.plugins')}>
      {shown.map(({ id, name, author, icon, iconUrl }) => (
        <div key={id} className='col-span-3 flex items-center gap-3 rounded-xl bg-surface p-3'>
          <PluginIcon icon={icon} iconUrl={iconUrl} size={38} />
          <div className='min-w-0 flex-1'>
            <p className='truncate text-sm font-semibold'>{name}</p>
            <p className='truncate text-xs text-muted'>{t('dashboard.plugins.by', { author })}</p>
          </div>
          <ToggleSwitch isSelected onChange={() => {}} />
        </div>
      ))}
    </PageBannerPreview>
  )
}

interface PluginsEmptyBannerProps {
  // The ways to install one that isn't in the list.
  fileButtons: ReactNode
  onBrowse: () => void
}

export const PluginsEmptyBanner = ({ fileButtons, onBrowse }: PluginsEmptyBannerProps) => {
  const { t } = useTranslation()
  return (
    <PageBannerArea hasToolbar>
      <PageBanner
        actions={
          <>
            <Button className='bg-white text-black hover:bg-white/85' onPress={onBrowse}>
              <PluginsIcon fontSize={18} />
              {t('dashboard.plugins.browse')}
            </Button>
            {fileButtons}
          </>
        }
        art={<PluginsPreview />}
        description={t('dashboard.plugins.emptyDescription')}
        title={t('dashboard.plugins.emptyTitle')}
      />
    </PageBannerArea>
  )
}
