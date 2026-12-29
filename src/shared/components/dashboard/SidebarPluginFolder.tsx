import type { Plugin } from '@/shared/stores/pluginsStore'
import type { ReactNode } from 'react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@heroui/react'
import { useRouter } from 'next/router'
import { PluginSymbol } from '@/features/plugins/components/PluginIcon'
import { AppTooltip } from '@/shared/components/AppTooltip'
import { ChevronUpIcon } from '@/shared/icons'

// How many plugins the closed folder shows
const PREVIEWS = 4

interface SidebarPluginFolderProps {
  // The link to the Plugins page, first in the open folder
  item: ReactNode
  plugins: Plugin[]
  isFolded: boolean
  hasNews: boolean
  onToggle: () => void
  children: ReactNode
}

// Plugins in a collapsed sidebar. Closed, it's one tile with small pictures of the first few. Open, it's
// the Plugins page with all of them under it, and an arrow at the top to close it.
export const SidebarPluginFolder = ({
  item,
  plugins,
  isFolded,
  hasNews,
  onToggle,
  children,
}: SidebarPluginFolderProps) => {
  const { t } = useTranslation()
  const router = useRouter()
  const isActive = ['/dashboard/plugins', '/dashboard/plugin'].includes(router.pathname)
  const folderRef = useRef<HTMLDivElement>(null)

  return (
    <div ref={folderRef} className='relative scroll-mb-2 rounded-xl bg-surface-secondary/50'>
      <div
        className={cn(
          'relative transition-[height] duration-200 ease-out motion-reduce:transition-none',
          isFolded ? 'h-11.75' : 'h-15',
        )}
      >
        <div
          className={cn(
            'absolute inset-0 transition-[scale,opacity] duration-200 motion-reduce:transition-none',
            !isFolded && 'scale-110 opacity-0',
          )}
          inert={!isFolded}
        >
          <span
            aria-hidden
            className={cn(
              'absolute top-1/2 -left-2 h-4 w-0.75 -translate-y-1/2 rounded-r-full bg-accent transition-[scale,opacity] duration-200',
              isActive ? 'scale-y-100 opacity-100' : 'scale-y-50 opacity-0',
            )}
          />
          <AppTooltip.Root delay={300}>
            <AppTooltip.Trigger className='size-full'>
              <button
                aria-expanded={false}
                aria-label='Show installed plugins'
                className='flex size-full cursor-pointer items-center justify-center rounded-xl outline-none transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-focus'
                type='button'
                onClick={onToggle}
              >
                <span className={cn('grid gap-0.75', plugins.length > 1 && 'grid-cols-2')}>
                  {plugins.slice(0, PREVIEWS).map(({ manifest, iconUrl }) => (
                    <PluginSymbol
                      key={manifest.id}
                      icon={manifest.icon}
                      iconUrl={iconUrl}
                      size={plugins.length > 1 ? 16 : 26}
                    />
                  ))}
                </span>
              </button>
            </AppTooltip.Trigger>
            <AppTooltip.Content placement='right'>
              {t('dashboard.sidebar.nav.plugins')}
            </AppTooltip.Content>
          </AppTooltip.Root>
          {hasNews && (
            <span
              aria-hidden
              className='absolute -top-0.5 -right-0.5 size-2 rounded-full bg-accent'
            />
          )}
        </div>
        <div
          className={cn(
            'absolute inset-x-0 top-0 flex flex-col transition-[scale,opacity] duration-200 motion-reduce:transition-none',
            isFolded && 'scale-75 opacity-0',
          )}
          inert={isFolded}
        >
          <button
            aria-expanded
            aria-label='Hide installed plugins'
            className='flex h-6 cursor-pointer items-center justify-center rounded-t-xl text-muted outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-focus'
            type='button'
            onClick={onToggle}
          >
            <ChevronUpIcon fontSize={16} />
          </button>
          {item}
        </div>
      </div>
      <div
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none',
          isFolded ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100',
        )}
        inert={isFolded}
        // On a short window they'd open out of sight
        onTransitionEnd={({ target, currentTarget, propertyName }) => {
          if (isFolded || target !== currentTarget || propertyName !== 'grid-template-rows') return
          folderRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        }}
      >
        {/* Wider than the folder, as the mark beside the open plugin sticks out of it */}
        <div className='-mx-2 min-h-0 overflow-hidden'>
          <div className='flex flex-col gap-1 px-2 pt-1'>{children}</div>
        </div>
      </div>
    </div>
  )
}
