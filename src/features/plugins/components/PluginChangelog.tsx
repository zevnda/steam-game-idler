import type { ListedPlugin } from '@/shared/stores/pluginsStore'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PluginChanges } from './PluginChanges'
import { Button, Typography } from '@heroui/react'
import { ExternalIcon } from '@/shared/icons'
import { openExternalLink } from '@/shared/utils/links'

// What's new in the current version, and on request in the ones before it. It scrolls by itself, so a
// long history doesn't push everything else down the page.
export const PluginChangelog = ({ listed }: { listed: ListedPlugin }) => {
  const { t } = useTranslation()
  const [showsOlder, setShowsOlder] = useState(false)
  const { changes, older, changelog } = listed

  return (
    <>
      <div className='-mr-2 flex max-h-80 flex-col gap-5 overflow-y-auto pr-2'>
        {changes && <PluginChanges text={changes} />}
        {showsOlder &&
          older.map(({ version, changes }) => (
            <div key={version} className='flex flex-col gap-1.5 border-t border-border pt-4'>
              <Typography weight='semibold'>{version}</Typography>
              <PluginChanges text={changes} />
            </div>
          ))}
      </div>
      {(older.length > 0 || changelog) && (
        <div className='flex flex-wrap gap-2'>
          {older.length > 0 && (
            <Button size='sm' variant='secondary' onPress={() => setShowsOlder(!showsOlder)}>
              {t(showsOlder ? 'common.showLess' : 'common.showMore')}
            </Button>
          )}
          {/* Only there if it has more than this shows. */}
          {changelog && (showsOlder || older.length === 0) && (
            <Button size='sm' variant='secondary' onPress={() => openExternalLink(changelog)}>
              {t('menu.changelog')}
              <ExternalIcon fontSize={14} />
            </Button>
          )}
        </div>
      )}
    </>
  )
}
