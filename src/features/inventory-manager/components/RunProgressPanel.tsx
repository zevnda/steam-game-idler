import type { ReactNode } from 'react'
import type { RunProgress } from '../types'
import { useTranslation } from 'react-i18next'
import { cn, ProgressBar } from '@heroui/react'

interface RunProgressPanelProps {
  title: string
  progress: RunProgress | null
  action?: ReactNode
  // Without the page's padding and the card around it
  isInModal?: boolean
}

// The centred progress panel for a badge scan, or a run of crafts, items turned into gems or booster packs,
// matching the achievement unlocker's scan card. A scan's total isn't known until the badge pages are read, so it starts indeterminate.
export const RunProgressPanel = ({ title, progress, action, isInModal }: RunProgressPanelProps) => {
  const { t } = useTranslation()
  return (
    <div className={cn(!isInModal && 'page-content')}>
      <div
        className={cn(
          'mx-auto flex max-w-xl flex-col items-center gap-5 px-8 py-14 text-center',
          !isInModal && 'rounded-2xl border border-border bg-surface',
        )}
      >
        <div className='flex flex-col gap-1.5'>
          <h3 className='text-lg font-bold text-balance'>{title}</h3>
          {progress && progress.total > 0 && (
            <span className='text-sm tabular-nums text-muted'>
              {t('dashboard.inventoryManager.badges.progress.count', {
                done: progress.done,
                total: progress.total,
              })}
            </span>
          )}
        </div>
        <ProgressBar
          aria-label={title}
          className='w-full max-w-md'
          isIndeterminate={!progress || progress.total === 0}
          maxValue={Math.max(progress?.total ?? 1, 1)}
          minValue={0}
          value={progress?.done ?? 0}
        >
          <ProgressBar.Track>
            <ProgressBar.Fill />
          </ProgressBar.Track>
        </ProgressBar>
        {action}
      </div>
    </div>
  )
}
