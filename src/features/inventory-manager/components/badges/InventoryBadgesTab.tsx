import type { TranslationKey } from '@/i18n'
import type { BadgeProgress } from '../../hooks/useBadgeCrafting'
import type { BadgeCraftResult, BadgeCraftSummary, CraftableBadge } from '../../types'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { TbCards } from 'react-icons/tb'
import { badgeKeyOf } from '../../hooks/useBadgeCrafting'
import { InventoryPreview } from '../InventoryEmptyBanner'
import { BadgeCraftCard } from './BadgeCraftCard'
import { Alert, Button, CloseButton, ProgressBar } from '@heroui/react'
import { useRouter } from 'next/router'
import { PageBanner, PageBannerArea } from '@/shared/components/dashboard/PageBanner'
import { GameGridSkeleton } from '@/shared/components/GameGridSkeleton'
import { navigateWithPageTransition } from '@/shared/utils/pageTransition'

const SKIP_REASON_KEYS: Record<string, TranslationKey> = {
  nothingToCraft: 'dashboard.inventoryManager.badges.results.nothingToCraft',
  rateLimited: 'dashboard.inventoryManager.badges.results.rateLimited',
  cancelled: 'dashboard.inventoryManager.badges.results.cancelled',
}

interface ProgressPanelProps {
  title: string
  progress: BadgeProgress | null
  action?: React.ReactNode
}

// The centred progress panel for a scan or a craft run, matching the achievement unlocker's scan
// card. A scan's total isn't known until the badge pages are read, so it starts indeterminate.
const ProgressPanel = ({ title, progress, action }: ProgressPanelProps) => {
  const { t } = useTranslation()
  return (
    <div className='page-content'>
      <div className='mx-auto flex max-w-xl flex-col items-center gap-5 rounded-2xl border border-border bg-surface px-8 py-14 text-center'>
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

interface RunResultsAlertProps {
  summary: BadgeCraftSummary
  nameFor: (result: BadgeCraftResult) => string
  onDismiss: () => void
}

// Shown after a run where something didn't get crafted, listing each one and why - a toast alone
// can't say which badges to look at.
const RunResultsAlert = ({ summary, nameFor, onDismiss }: RunResultsAlertProps) => {
  const { t } = useTranslation()
  const notCrafted = summary.results.filter(result => result.outcome.status !== 'crafted')
  return (
    <Alert status='warning'>
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>
          {t('dashboard.inventoryManager.badges.results.title', { count: notCrafted.length })}
        </Alert.Title>
        <Alert.Description>
          <ul className='mt-1 flex flex-col gap-0.5'>
            {notCrafted.map(result => (
              <li key={badgeKeyOf(result)}>
                <span className='font-medium'>{nameFor(result)}</span>
                {' - '}
                {result.outcome.status === 'skipped'
                  ? t(SKIP_REASON_KEYS[result.outcome.reason])
                  : t('dashboard.inventoryManager.badges.results.failed')}
              </li>
            ))}
          </ul>
        </Alert.Description>
      </Alert.Content>
      <CloseButton aria-label={t('common.actions.close')} onPress={onDismiss} />
    </Alert>
  )
}

interface InventoryBadgesTabProps {
  badges: CraftableBadge[]
  failedAppIds: number[]
  hasScanned: boolean
  // Any inventory action running (listing, removing listings or crafting) - see InventoryManagerPage.
  isBusy: boolean
  isScanning: boolean
  scanProgress: BadgeProgress | null
  isCrafting: boolean
  craftProgress: BadgeProgress | null
  isCancelling: boolean
  lastRun: BadgeCraftSummary | null
  onCraft: (badge: CraftableBadge) => void
  onCancel: () => void
  onDismissLastRun: () => void
}

// The Badges tab's body: a progress panel while scanning or crafting, a banner when nothing is ready
// to craft, otherwise the craftable badges on the same game cards as every other grid.
export const InventoryBadgesTab = ({
  badges,
  failedAppIds,
  hasScanned,
  isBusy,
  isScanning,
  scanProgress,
  isCrafting,
  craftProgress,
  isCancelling,
  lastRun,
  onCraft,
  onCancel,
  onDismissLastRun,
}: InventoryBadgesTabProps) => {
  const { t } = useTranslation()
  const router = useRouter()
  // Names of every badge seen this visit, so the results list can still name one that dropped off
  // the grid (e.g. its set turned out to be gone).
  const namesRef = useRef(new Map<string, string>())
  for (const badge of badges) {
    namesRef.current.set(badgeKeyOf(badge), badge.appName || String(badge.appId))
  }
  const nameFor = (result: BadgeCraftResult) =>
    namesRef.current.get(badgeKeyOf(result)) ?? String(result.appId)

  if (isCrafting) {
    return (
      <ProgressPanel
        action={
          <Button isPending={isCancelling} variant='secondary' onPress={onCancel}>
            {t('common.actions.stop')}
          </Button>
        }
        progress={craftProgress}
        title={t('dashboard.inventoryManager.badges.progress.crafting')}
      />
    )
  }
  if (isScanning) {
    return (
      <ProgressPanel
        progress={scanProgress}
        title={t('dashboard.inventoryManager.badges.progress.scanning')}
      />
    )
  }
  if (!hasScanned) {
    return <GameGridSkeleton />
  }

  // Notices sit in the same padded column as the grid or banner below them. `.page-content` and
  // PageBannerArea each add the floating toolbar's height as top padding, so giving every notice its
  // own wrapper stacked that offset once per notice, leaving a large gap above the cards.
  const notices = (
    <>
      {lastRun && (
        <RunResultsAlert nameFor={nameFor} summary={lastRun} onDismiss={onDismissLastRun} />
      )}
      {failedAppIds.length > 0 && (
        <Alert status='warning'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              {t('dashboard.inventoryManager.badges.someFailed')}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}
    </>
  )

  if (badges.length === 0) {
    return (
      <PageBannerArea hasToolbar>
        <div className='flex flex-col gap-4'>
          {notices}
          <PageBanner
            actions={
              <Button
                className='bg-white text-black hover:bg-white/85'
                onPress={() => navigateWithPageTransition(router, '/dashboard/card-farming')}
              >
                <TbCards fontSize={18} />
                {t('dashboard.sidebar.nav.cardFarming')}
              </Button>
            }
            art={<InventoryPreview />}
            description={t('dashboard.inventoryManager.badges.empty.description')}
            title={t('dashboard.inventoryManager.badges.empty.title')}
          />
        </div>
      </PageBannerArea>
    )
  }

  return (
    <div className='page-content flex flex-col gap-4'>
      {notices}
      <div className='game-grid'>
        {badges.map(badge => (
          <BadgeCraftCard
            key={badgeKeyOf(badge)}
            badge={badge}
            isDisabled={isBusy}
            onCraft={() => onCraft(badge)}
          />
        ))}
      </div>
    </div>
  )
}
