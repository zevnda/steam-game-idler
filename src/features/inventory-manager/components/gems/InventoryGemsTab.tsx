import type { TranslationKey } from '@/i18n'
import type { ReactNode } from 'react'
import type { useGems } from '../../hooks/useGems'
import type { GemItem, TurnInResult } from '../../types'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { RiSearchLine } from 'react-icons/ri'
import { TbDiamond } from 'react-icons/tb'
import { gemValueIdOf } from '../../hooks/useGems'
import { InventoryPreview } from '../InventoryEmptyBanner'
import { InventorySkeleton } from '../InventorySkeleton'
import { RunProgressPanel } from '../RunProgressPanel'
import { GEM_BAR_CLASSNAME, VirtualizedCardGrid } from '../VirtualizedCardGrid'
import { GemBalance } from './GemBalance'
import { GemItemCard } from './GemItemCard'
import { Alert, Button, CloseButton, EmptyState, Typography } from '@heroui/react'
import { PageBanner, PageBannerArea } from '@/shared/components/dashboard/PageBanner'

const REASON_KEYS: Record<string, TranslationKey> = {
  rateLimited: 'dashboard.inventoryManager.badges.results.rateLimited',
  cancelled: 'dashboard.inventoryManager.badges.results.cancelled',
}

// Why some items weren't turned in, one line per reason rather than per item: they all end the same way
// after a stop or a rate limit, and there can be hundreds.
const RunResultsAlert = ({
  results,
  onDismiss,
}: {
  results: TurnInResult[]
  onDismiss: () => void
}) => {
  const { t } = useTranslation()
  const reasons = new Map<string, number>()
  for (const { outcome } of results) {
    if (outcome.status === 'done') continue
    const reason = outcome.status === 'failed' ? outcome.message : t(REASON_KEYS[outcome.status])
    reasons.set(reason, (reasons.get(reason) ?? 0) + 1)
  }
  const count = [...reasons.values()].reduce((sum, value) => sum + value, 0)
  return (
    <Alert status='warning'>
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{t('dashboard.inventoryManager.gems.notTurnedIn', { count })}</Alert.Title>
        <Alert.Description>
          {[...reasons].map(([reason, items]) => (
            <p key={reason}>{`${reason} (${items})`}</p>
          ))}
        </Alert.Description>
      </Alert.Content>
      <CloseButton aria-label={t('common.actions.close')} onPress={onDismiss} />
    </Alert>
  )
}

interface InventoryGemsTabProps {
  gems: ReturnType<typeof useGems>
  // Search, sorting and filters
  filterPanel: ReactNode
  // Already filtered, in the order to show them
  items: GemItem[]
  isFiltered: boolean
  isBusy: boolean
  selectedIds: Set<string>
  availableOf: (item: GemItem) => number
  priceOf: (item: GemItem) => string | null
  onToggleSelect: (item: GemItem) => void
  onTurnIn: (item: GemItem) => void
}

export const InventoryGemsTab = ({
  gems,
  filterPanel,
  items,
  isFiltered,
  isBusy,
  selectedIds,
  availableOf,
  priceOf,
  onToggleSelect,
  onTurnIn,
}: InventoryGemsTabProps) => {
  const { t } = useTranslation()
  const { inventory, values, lastRun } = gems

  const cards = useMemo(
    () => (item: GemItem, isMeasured: boolean) => (
      <GemItemCard
        available={availableOf(item)}
        gems={values[gemValueIdOf(item)]}
        isDisabled={isBusy}
        isSelected={!isMeasured && selectedIds.has(item.id)}
        item={item}
        price={priceOf(item)}
        onToggleSelect={() => !isMeasured && onToggleSelect(item)}
        onTurnIn={() => !isMeasured && onTurnIn(item)}
      />
    ),
    [availableOf, values, isBusy, selectedIds, priceOf, onToggleSelect, onTurnIn],
  )

  if (gems.isRunning) {
    return (
      <RunProgressPanel
        action={
          <Button isPending={gems.isCancelling} variant='secondary' onPress={gems.cancel}>
            {t('common.actions.stop')}
          </Button>
        }
        progress={gems.progress}
        title={t('dashboard.inventoryManager.gems.running')}
      />
    )
  }
  if (gems.isLoading || !inventory) return <InventorySkeleton tab='gems' />

  const top = (
    <>
      {lastRun && <RunResultsAlert results={lastRun} onDismiss={gems.dismissLastRun} />}
      <GemBalance
        inventory={inventory}
        isDisabled={isBusy}
        isExchanging={gems.isExchanging}
        onExchange={gems.exchange}
      />
    </>
  )

  if (inventory.items.length === 0) {
    return (
      <PageBannerArea hasToolbar>
        <div className='flex flex-col gap-4'>
          {top}
          <PageBanner
            art={<InventoryPreview />}
            description={null}
            title={t('dashboard.inventoryManager.gems.empty')}
          />
        </div>
      </PageBannerArea>
    )
  }

  return (
    <div className='flex h-full min-h-0'>
      {filterPanel}
      <div className='flex min-h-0 min-w-0 flex-1 flex-col'>
        <div className={GEM_BAR_CLASSNAME}>{top}</div>
        <div className='min-h-0 flex-1 overflow-hidden'>
          <VirtualizedCardGrid
            className='pt-1 pb-6'
            emptyState={
              <EmptyState className='flex h-full flex-col items-center justify-center gap-2 p-8 text-center'>
                {isFiltered ? <RiSearchLine fontSize={40} /> : <TbDiamond fontSize={40} />}
                <Typography type='h3'>
                  {t(
                    isFiltered
                      ? 'dashboard.inventoryManager.empty.title'
                      : 'dashboard.inventoryManager.gems.empty',
                  )}
                </Typography>
              </EmptyState>
            }
            idOf={item => item.id}
            items={items}
            renderCard={item => cards(item, false)}
            renderMeasuredCard={item => cards(item, true)}
          />
        </div>
      </div>
    </div>
  )
}
