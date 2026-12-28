import type { useBoosters } from '../../hooks/useBoosters'
import { useTranslation } from 'react-i18next'
import { RunProgressPanel } from '../RunProgressPanel'
import { Button, cn, Modal } from '@heroui/react'
import Image from 'next/image'
import { GameThumbnail } from '@/shared/components/GameThumbnail'
import { ModalDragRegion } from '@/shared/components/ModalDragRegion'
import { TierBadge } from '@/shared/components/TierBadge'
import { PackIcon, SparklesIcon } from '@/shared/icons'

interface BoosterPacksModalProps {
  boosters: ReturnType<typeof useBoosters>
  isOpen: boolean
  canOpenAll: boolean
  isBusy: boolean
  onClose: () => void
  onUpgrade: () => void
}

// The packs the account owns, to open one by one or, with Gamer, all at once. What was in them shows
// above the rest.
export const BoosterPacksModal = ({
  boosters,
  isOpen,
  canOpenAll,
  isBusy,
  onClose,
  onUpgrade,
}: BoosterPacksModalProps) => {
  const { t } = useTranslation()
  const packs = boosters.packs ?? []
  const all = packs.flatMap(({ appId, assetIds }) => assetIds.map(assetId => ({ appId, assetId })))
  const isOpening = boosters.running === 'opening'

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={open => {
        if (open) return
        boosters.clearOpenedCards()
        onClose()
      }}
    >
      <Modal.Backdrop>
        <ModalDragRegion />
        <Modal.Container scroll='inside' size='lg'>
          <Modal.Dialog>
            <Modal.Header className='flex-col items-start gap-1'>
              <Modal.Heading>{t('dashboard.inventoryManager.filter.boosters')}</Modal.Heading>
              {packs.length > 0 && (
                <p className='text-sm text-muted'>{t('dashboard.inventoryManager.gems.warning')}</p>
              )}
              <Modal.CloseTrigger />
            </Modal.Header>
            <Modal.Body className='flex flex-col gap-4'>
              {isOpening && (boosters.progress?.total ?? 0) > 1 ? (
                <RunProgressPanel
                  isInModal
                  action={
                    <Button
                      isPending={boosters.isCancelling}
                      variant='secondary'
                      onPress={boosters.cancel}
                    >
                      {t('common.actions.stop')}
                    </Button>
                  }
                  progress={boosters.progress}
                  title={t('dashboard.inventoryManager.filter.boosters')}
                />
              ) : (
                <>
                  {boosters.openedCards.length > 0 && (
                    <ul
                      className={cn(
                        'grid grid-cols-3 gap-3',
                        // One pack's cards get the whole width
                        boosters.openedCards.length > 3 && 'sm:grid-cols-6',
                      )}
                    >
                      {boosters.openedCards.map((card, index) => (
                        <li
                          key={card.id}
                          className={cn(
                            'pro-fade-in-up relative flex flex-col items-center gap-1.5 rounded-xl bg-surface p-2',
                            card.foil && 'holo-card',
                          )}
                          style={{ animationDelay: `${Math.min(index, 11) * 80}ms` }}
                        >
                          <Image
                            alt=''
                            className={cn(
                              'w-full object-contain',
                              boosters.openedCards.length > 3 ? 'h-24' : 'h-44',
                            )}
                            height={176}
                            src={card.image}
                            width={176}
                          />
                          <span
                            className='line-clamp-2 text-center text-xs font-semibold'
                            title={card.name}
                          >
                            {card.name}
                          </span>
                          {card.foil && (
                            <SparklesIcon
                              aria-label={t('dashboard.inventoryManager.filter.foil')}
                              className='absolute top-1.5 right-1.5 text-accent'
                              fontSize={14}
                            />
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  <ul className='flex flex-col gap-2'>
                    {packs.map(({ id, appId, name, isMarketable, assetIds }) => (
                      <li
                        key={id}
                        className='flex items-center gap-3 rounded-xl border border-border bg-surface p-2 pr-3'
                      >
                        <div className='w-24 shrink-0'>
                          <GameThumbnail appId={appId} name={name} />
                        </div>
                        <div className='flex min-w-0 flex-1 flex-col'>
                          <span className='truncate text-sm font-semibold' title={name}>
                            {name}
                          </span>
                          {!isMarketable && (
                            <span className='text-xs text-warning'>
                              {t('dashboard.inventoryManager.gems.cantBeSold')}
                            </span>
                          )}
                        </div>
                        {assetIds.length > 1 && (
                          <span className='text-xs font-semibold text-muted tabular-nums'>
                            {`×${assetIds.length}`}
                          </span>
                        )}
                        <Button
                          isDisabled={isBusy}
                          size='sm'
                          variant='secondary'
                          onPress={() => boosters.open([{ appId, assetId: assetIds[0] }])}
                        >
                          {t('notifications.open')}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Modal.Body>
            {all.length > 1 && !isOpening && (
              <Modal.Footer>
                <Button
                  className={!canOpenAll ? 'opacity-50' : undefined}
                  isDisabled={isBusy}
                  onPress={() => (canOpenAll ? boosters.open(all) : onUpgrade())}
                >
                  <PackIcon fontSize={16} />
                  {t('dashboard.inventoryManager.boosters.openAll')}
                  {!canOpenAll && <TierBadge tier='gamer' />}
                </Button>
              </Modal.Footer>
            )}
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}
