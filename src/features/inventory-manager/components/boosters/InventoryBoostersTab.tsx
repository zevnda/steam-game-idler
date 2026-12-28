import type { TranslationKey } from '@/i18n'
import type { useBoosters } from '../../hooks/useBoosters'
import type { BoosterGame, MakePackResult } from '../../types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RiSearchLine } from 'react-icons/ri'
import { TbBox, TbCalendarRepeat, TbDiamond } from 'react-icons/tb'
import { GemReviewModal } from '../gems/GemReviewModal'
import { BOOSTER_FILTERS, InventoryFilterPanel } from '../InventoryFilterPanel'
import { InventorySkeleton } from '../InventorySkeleton'
import { RunProgressPanel } from '../RunProgressPanel'
import { GEM_BAR_CLASSNAME, VirtualizedCardGrid } from '../VirtualizedCardGrid'
import { BoosterGameCard } from './BoosterGameCard'
import { BoosterPacksModal } from './BoosterPacksModal'
import { DailyPacksModal } from './DailyPacksModal'
import { Alert, Button, CloseButton, EmptyState, Spinner, Typography } from '@heroui/react'
import { CountChip } from '@/shared/components/dashboard/PageToolbar'
import { TierBadge } from '@/shared/components/TierBadge'
import { useProModalStore } from '@/shared/stores/proModalStore'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'
import { hasGamerAccess } from '@/shared/utils/subscriptionAccess'

// Roughly how long one takes: the pause in boosters.rs plus Steam's answer
const SECONDS_PER_PACK = 3

// By status, or the reason boosters.rs gives for not trying
const REASON_KEYS: Record<string, TranslationKey> = {
  rateLimited: 'dashboard.inventoryManager.badges.results.rateLimited',
  cancelled: 'dashboard.inventoryManager.badges.results.cancelled',
  already_made: 'dashboard.inventoryManager.boosters.alreadyMade',
  not_enough_gems: 'dashboard.inventoryManager.boosters.notEnough',
}
const OTHER_REASON: TranslationKey = 'common.errors.generic'

// Why some packs weren't made, one line per reason like the Gems tab's
const RunResultsAlert = ({
  results,
  onDismiss,
}: {
  results: MakePackResult[]
  onDismiss: () => void
}) => {
  const { t } = useTranslation()
  const reasons = new Map<string, number>()
  for (const { outcome } of results) {
    if (outcome.status === 'done') continue
    const reason = outcome.status === 'failed' ? outcome.message : outcome.status
    const text = t(REASON_KEYS[reason] ?? OTHER_REASON)
    reasons.set(text, (reasons.get(text) ?? 0) + 1)
  }
  const count = [...reasons.values()].reduce((sum, value) => sum + value, 0)
  return (
    <Alert status='warning'>
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{t('dashboard.inventoryManager.boosters.notMade', { count })}</Alert.Title>
        <Alert.Description>
          {[...reasons].map(([reason, packs]) => (
            <p key={reason}>{`${reason} (${packs})`}</p>
          ))}
        </Alert.Description>
      </Alert.Content>
      <CloseButton aria-label={t('common.actions.close')} onPress={onDismiss} />
    </Alert>
  )
}

const candidateOf = ({ appId, name, price }: BoosterGame) => ({
  id: String(appId),
  appId,
  name,
  appName: '',
  image: `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`,
  gems: price,
  // One per game per day
  assetIds: [String(appId)],
})

interface InventoryBoostersTabProps {
  boosters: ReturnType<typeof useBoosters>
  // Any inventory action running
  isBusy: boolean
  // The games picked with the toolbar's button, to review
  reviewed: BoosterGame[] | null
  onReview: (games: BoosterGame[] | null) => void
}

export const InventoryBoostersTab = ({
  boosters,
  isBusy,
  reviewed,
  onReview,
}: InventoryBoostersTabProps) => {
  const { t } = useTranslation()
  const isGamer = hasGamerAccess(useSubscriptionStore(state => state.subscriptionTier))
  const openProModalWithTier = useProModalStore(state => state.openWithTier)
  const [openModal, setOpenModal] = useState<'packs' | 'daily' | null>(null)
  const packCount = boosters.packs?.reduce((sum, { assetIds }) => sum + assetIds.length, 0)

  // Selecting is the start of making several at once
  const gamerOnly = (action: () => void) => () =>
    isGamer ? action() : openProModalWithTier('gamer')

  const handleMake = (requests: { appId: number; gems: number }[]) => {
    // Checked again here, so a downgrade while the list was open can't still make several
    if (requests.length > 1 && !hasGamerAccess(useSubscriptionStore.getState().subscriptionTier)) {
      openProModalWithTier('gamer')
      return
    }
    boosters.make(requests.map(({ appId, gems }) => ({ appId, price: gems })))
  }

  if (boosters.running === 'making') {
    return (
      <RunProgressPanel
        action={
          <Button isPending={boosters.isCancelling} variant='secondary' onPress={boosters.cancel}>
            {t('common.actions.stop')}
          </Button>
        }
        progress={boosters.progress}
        title={t('dashboard.inventoryManager.filter.boosters')}
      />
    )
  }
  if (boosters.isLoading || !boosters.hasLoaded) return <InventorySkeleton tab='boosters' />

  const renderCard = (game: BoosterGame, isMeasured: boolean) => (
    <BoosterGameCard
      canAfford={game.price <= boosters.gems}
      game={game}
      isDaily={boosters.dailyIds.has(game.appId)}
      isDisabled={isBusy}
      isSelected={!isMeasured && boosters.selectedIds.has(game.appId)}
      onMake={() => !isMeasured && onReview([game])}
      onToggleDaily={gamerOnly(() => boosters.toggleDaily(game))}
      onToggleSelect={gamerOnly(() => boosters.toggleSelect(game))}
    />
  )

  return (
    <div className='flex h-full min-h-0'>
      <InventoryFilterPanel
        filterKeys={BOOSTER_FILTERS}
        filterValues={boosters.filterValues}
        isDisabled={isBusy || !boosters.hasGames}
        searchQuery={boosters.searchQuery}
        sortStyle={boosters.sortStyle}
        sortStyles={boosters.sortStyles}
        onFilterValuesChange={boosters.setFilterValues}
        onSearchQueryChange={boosters.setSearchQuery}
        onSortStyleChange={boosters.setSortStyle}
      />
      <div className='flex min-h-0 min-w-0 flex-1 flex-col'>
        <div className={GEM_BAR_CLASSNAME}>
          {boosters.lastRun && (
            <RunResultsAlert results={boosters.lastRun} onDismiss={boosters.dismissLastRun} />
          )}
          <div className='flex flex-wrap items-center gap-x-8 gap-y-3 rounded-2xl border border-border bg-surface px-5 py-4'>
            <span className='flex items-center gap-3'>
              <TbDiamond aria-hidden className='text-accent' fontSize={26} />
              <span className='flex flex-col'>
                <span className='text-xs text-muted'>
                  {t('dashboard.inventoryManager.tabs.gems')}
                </span>
                <span className='text-xl leading-tight font-bold tabular-nums'>
                  {boosters.gems.toLocaleString()}
                </span>
              </span>
            </span>
            <span className='flex items-center gap-3'>
              <TbBox aria-hidden className='text-accent' fontSize={26} />
              <span className='flex flex-col'>
                <span className='text-xs text-muted'>
                  {t('dashboard.inventoryManager.filter.boosters')}
                </span>
                <span className='text-xl leading-tight font-bold tabular-nums'>
                  {packCount === undefined ? (
                    <Spinner aria-label='Looking for booster packs' size='sm' />
                  ) : (
                    packCount.toLocaleString()
                  )}
                </span>
              </span>
            </span>
            <div className='ml-auto flex gap-2'>
              <Button
                isDisabled={!packCount || isBusy}
                variant='secondary'
                onPress={() => setOpenModal('packs')}
              >
                <TbBox fontSize={18} />
                {t('notifications.open')}
              </Button>
              <Button
                className={!isGamer ? 'opacity-50' : undefined}
                variant='secondary'
                onPress={gamerOnly(() => setOpenModal('daily'))}
              >
                <TbCalendarRepeat fontSize={18} />
                {t('dashboard.inventoryManager.boosters.daily')}
                {boosters.list.games.length > 0 && <CountChip count={boosters.list.games.length} />}
                {!isGamer && <TierBadge tier='gamer' />}
              </Button>
            </div>
          </div>
        </div>
        <div className='min-h-0 flex-1 overflow-hidden'>
          <VirtualizedCardGrid
            className='pt-1 pb-6'
            emptyState={
              <EmptyState className='flex h-full flex-col items-center justify-center gap-2 p-8 text-center'>
                {boosters.isFiltered ? <RiSearchLine fontSize={40} /> : <TbBox fontSize={40} />}
                <Typography type='h3'>
                  {t(
                    boosters.isFiltered
                      ? 'common.search.noResultsTitle'
                      : 'dashboard.inventoryManager.boosters.empty',
                  )}
                </Typography>
              </EmptyState>
            }
            idOf={game => String(game.appId)}
            items={boosters.games}
            renderCard={game => renderCard(game, false)}
            renderMeasuredCard={game => renderCard(game, true)}
          />
        </div>
      </div>

      <GemReviewModal
        budget={boosters.gems}
        candidates={reviewed?.map(candidateOf) ?? null}
        secondsPerItem={SECONDS_PER_PACK}
        title={t('dashboard.inventoryManager.boosters.make')}
        onClose={() => onReview(null)}
        onConfirm={handleMake}
      />
      <BoosterPacksModal
        boosters={boosters}
        canOpenAll={isGamer}
        isBusy={isBusy}
        isOpen={openModal === 'packs'}
        onClose={() => setOpenModal(null)}
        onUpgrade={() => openProModalWithTier('gamer')}
      />
      <DailyPacksModal
        isOpen={openModal === 'daily'}
        list={boosters.list}
        prices={boosters.prices}
        onChange={boosters.saveList}
        onClose={() => setOpenModal(null)}
      />
    </div>
  )
}
