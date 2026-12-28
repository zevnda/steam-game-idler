import type { ReactNode } from 'react'
import type { InventoryTab } from '../types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertDialog, Button } from '@heroui/react'
import { PageToolbar } from '@/shared/components/dashboard/PageToolbar'
import { TierBadge } from '@/shared/components/TierBadge'
import { RefreshIcon, SettingsIcon } from '@/shared/icons'
import { useProModalStore } from '@/shared/stores/proModalStore'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'
import { formatDuration } from '@/shared/utils/formatDuration'
import { hasGamerAccess } from '@/shared/utils/subscriptionAccess'

// Matches src-tauri/src/inventory/market.rs::remove_market_listings' fixed 1000ms delay between
// each listing cancellation - unlike listing/selling, this isn't a configurable sellDelay setting.
const REMOVE_LISTING_DELAY_SECONDS = 1

interface InventoryPageHeaderProps {
  // The tab list, in the toolbar's title slot (each tab carries its own count).
  tabs: ReactNode
  activeTab: InventoryTab
  // The other tabs' own toolbar buttons, shown in place of the item actions while one is active.
  tabActions: ReactNode
  itemCount: number
  selectedCount: number
  dupesCount: number
  // This account's inventory-manager `sellDelay` setting (seconds between each listing request the
  // backend makes - src-tauri/src/inventory/market.rs::list_items) - used only to estimate how long
  // a bulk action will take in the confirm dialogs below, not to drive any actual delay here.
  sellDelaySeconds: number
  // Gates the action buttons/pagination row - `false` before the account's inventory has been
  // fetched at least once this page visit (still initializing, or the connect panel is showing).
  // The title/count row itself always renders (see InventoryManagerPage's own doc comment on why -
  // every other page's header mounts unconditionally too).
  hasLoaded: boolean
  isFetching: boolean
  isListing: boolean
  isSellingAll: boolean
  isSellingDupes: boolean
  isRemovingListings: boolean
  // `isListing || isSellingAll || isSellingDupes || isRemovingListings`, computed once by
  // InventoryManagerPage (also passed to InventoryItemGrid) rather than re-derived here, so both
  // consumers agree on what "busy" means.
  isBusy: boolean
  onRefresh: () => void
  onOpenSettings: () => void
  onListSelected: () => void
  onSellAll: () => void
  onSellDupes: () => void
  onRemoveListings: () => void
}

// This page's toolbar: the Items/Badges/Gems tabs (each with its own count), the Items tab's bulk actions
// (list selected / list all / list dupes / remove listings) and refresh button - or, on another
// tab, the `tabActions` the page passes in - and the settings-gear shortcut. Mirrors `main`'s
// PageHeader scope minus pagination (InventoryItemGrid is now virtualized - a single scrolling
// view, no per-page split), with HeroUI v3's `AlertDialog` replacing `main`'s `CustomModal`-based
// confirmations (same component Sidebar's sign-out confirm already established). "List dupes" is
// this file's one gamer-tier gate ("Craft all" lives in the page's `tabActions`) - enforced only
// at the call site, no Rust-side check.
export const InventoryPageHeader = ({
  tabs,
  activeTab,
  tabActions,
  itemCount,
  selectedCount,
  dupesCount,
  sellDelaySeconds,
  hasLoaded,
  isFetching,
  isListing,
  isSellingAll,
  isSellingDupes,
  isRemovingListings,
  isBusy,
  onRefresh,
  onOpenSettings,
  onListSelected,
  onSellAll,
  onSellDupes,
  onRemoveListings,
}: InventoryPageHeaderProps) => {
  const { t } = useTranslation()
  const subscriptionTier = useSubscriptionStore(state => state.subscriptionTier)
  const canSellDupes = hasGamerAccess(subscriptionTier)
  const openProModalWithTier = useProModalStore(state => state.openWithTier)

  const [openDialog, setOpenDialog] = useState<
    'listSelected' | 'sellAll' | 'sellDupes' | 'removeListings' | null
  >(null)
  const closeDialog = () => setOpenDialog(null)

  return (
    <>
      <PageToolbar start={tabs}>
        {hasLoaded && activeTab !== 'items' && tabActions}

        {hasLoaded && activeTab === 'items' && (
          <>
            <Button
              isDisabled={!hasLoaded || selectedCount === 0 || isBusy}
              isPending={isListing}
              variant='secondary'
              onPress={() => setOpenDialog('listSelected')}
            >
              {t('dashboard.inventoryManager.actions.listSelected', { count: selectedCount })}
            </Button>

            <Button
              isDisabled={!hasLoaded || itemCount === 0 || isBusy}
              isPending={isSellingAll}
              variant='secondary'
              onPress={() => setOpenDialog('sellAll')}
            >
              {t('dashboard.inventoryManager.actions.sellAll', { count: itemCount })}
            </Button>

            {/* `isDisabled` only reflects the real "nothing to sell" reason (itemCount === 0)
                      - a gamer-tier gate is styled to look disabled but stays a real, pressable
                      Button whose `onPress` opens the upsell instead. HeroUI's Button maps
                      `isDisabled` to a native `disabled` attribute, which would otherwise swallow
                      the real click a gated upsell needs entirely (confirmed live via CDP), not
                      just block bubbling to a wrapper. */}
            <Button
              className={!canSellDupes ? 'opacity-50' : undefined}
              isDisabled={!hasLoaded || itemCount === 0 || isBusy}
              isPending={isSellingDupes}
              variant='secondary'
              onPress={() =>
                canSellDupes ? setOpenDialog('sellDupes') : openProModalWithTier('gamer')
              }
            >
              {t('dashboard.inventoryManager.actions.sellDupes')}
              {!canSellDupes && <TierBadge tier='gamer' />}
            </Button>

            <Button
              isDisabled={!hasLoaded || itemCount === 0 || isBusy}
              isPending={isRemovingListings}
              variant='danger-soft'
              onPress={() => setOpenDialog('removeListings')}
            >
              {t('dashboard.inventoryManager.actions.removeListings')}
            </Button>

            <Button
              isIconOnly
              aria-label={t('common.actions.refresh')}
              isPending={isFetching}
              variant='secondary'
              onPress={onRefresh}
            >
              <RefreshIcon fontSize={18} />
            </Button>
          </>
        )}

        <Button
          isIconOnly
          aria-label={t('common.actions.settings')}
          variant='secondary'
          onPress={onOpenSettings}
        >
          <SettingsIcon fontSize={18} />
        </Button>
      </PageToolbar>

      <AlertDialog
        isOpen={openDialog === 'listSelected'}
        onOpenChange={open => !open && closeDialog()}
      >
        <AlertDialog.Backdrop>
          <AlertDialog.Container>
            <AlertDialog.Dialog>
              <AlertDialog.Header>
                <AlertDialog.Heading>
                  {t('dashboard.inventoryManager.confirm.listSelected.title', {
                    count: selectedCount,
                  })}
                </AlertDialog.Heading>
              </AlertDialog.Header>
              <AlertDialog.Body>
                {t('dashboard.inventoryManager.confirm.listSelected.description')}{' '}
                {t('dashboard.inventoryManager.confirm.duration', {
                  time: formatDuration(selectedCount * sellDelaySeconds),
                })}
              </AlertDialog.Body>
              <AlertDialog.Footer>
                <Button variant='secondary' onPress={closeDialog}>
                  {t('common.actions.cancel')}
                </Button>
                <Button
                  onPress={() => {
                    onListSelected()
                    closeDialog()
                  }}
                >
                  {t('common.actions.submit')}
                </Button>
              </AlertDialog.Footer>
            </AlertDialog.Dialog>
          </AlertDialog.Container>
        </AlertDialog.Backdrop>
      </AlertDialog>

      <AlertDialog isOpen={openDialog === 'sellAll'} onOpenChange={open => !open && closeDialog()}>
        <AlertDialog.Backdrop>
          <AlertDialog.Container>
            <AlertDialog.Dialog>
              <AlertDialog.Header>
                <AlertDialog.Heading>
                  {t('dashboard.inventoryManager.confirm.sellAll.title')}
                </AlertDialog.Heading>
              </AlertDialog.Header>
              <AlertDialog.Body>
                {t('dashboard.inventoryManager.confirm.sellAll.description', {
                  count: itemCount,
                })}{' '}
                {t('dashboard.inventoryManager.confirm.duration', {
                  time: formatDuration(itemCount * sellDelaySeconds),
                })}
              </AlertDialog.Body>
              <AlertDialog.Footer>
                <Button variant='secondary' onPress={closeDialog}>
                  {t('common.actions.cancel')}
                </Button>
                <Button
                  onPress={() => {
                    onSellAll()
                    closeDialog()
                  }}
                >
                  {t('common.actions.submit')}
                </Button>
              </AlertDialog.Footer>
            </AlertDialog.Dialog>
          </AlertDialog.Container>
        </AlertDialog.Backdrop>
      </AlertDialog>

      <AlertDialog
        isOpen={openDialog === 'sellDupes'}
        onOpenChange={open => !open && closeDialog()}
      >
        <AlertDialog.Backdrop>
          <AlertDialog.Container>
            <AlertDialog.Dialog>
              <AlertDialog.Header>
                <AlertDialog.Heading>
                  {t('dashboard.inventoryManager.confirm.sellDupes.title')}
                </AlertDialog.Heading>
              </AlertDialog.Header>
              <AlertDialog.Body>
                {t('dashboard.inventoryManager.confirm.sellAll.description', {
                  count: dupesCount,
                })}{' '}
                {t('dashboard.inventoryManager.confirm.sellDupes.keepOne')}{' '}
                {t('dashboard.inventoryManager.confirm.duration', {
                  time: formatDuration(dupesCount * sellDelaySeconds),
                })}
              </AlertDialog.Body>
              <AlertDialog.Footer>
                <Button variant='secondary' onPress={closeDialog}>
                  {t('common.actions.cancel')}
                </Button>
                <Button
                  onPress={() => {
                    onSellDupes()
                    closeDialog()
                  }}
                >
                  {t('common.actions.submit')}
                </Button>
              </AlertDialog.Footer>
            </AlertDialog.Dialog>
          </AlertDialog.Container>
        </AlertDialog.Backdrop>
      </AlertDialog>

      <AlertDialog
        isOpen={openDialog === 'removeListings'}
        onOpenChange={open => !open && closeDialog()}
      >
        <AlertDialog.Backdrop>
          <AlertDialog.Container>
            <AlertDialog.Dialog>
              <AlertDialog.Header>
                <AlertDialog.Heading>
                  {t('dashboard.inventoryManager.confirm.removeListings.title')}
                </AlertDialog.Heading>
              </AlertDialog.Header>
              <AlertDialog.Body>
                {t('dashboard.inventoryManager.confirm.duration', {
                  time: formatDuration(itemCount * REMOVE_LISTING_DELAY_SECONDS),
                })}
              </AlertDialog.Body>
              <AlertDialog.Footer>
                <Button variant='secondary' onPress={closeDialog}>
                  {t('common.actions.cancel')}
                </Button>
                <Button
                  variant='danger-soft'
                  onPress={() => {
                    onRemoveListings()
                    closeDialog()
                  }}
                >
                  {t('dashboard.inventoryManager.actions.removeListings')}
                </Button>
              </AlertDialog.Footer>
            </AlertDialog.Dialog>
          </AlertDialog.Container>
        </AlertDialog.Backdrop>
      </AlertDialog>
    </>
  )
}
