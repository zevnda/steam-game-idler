import type { GemItem } from '../../types'
import { useTranslation } from 'react-i18next'
import { shortItemName } from '../../utils/itemFilters'
import { ITEM_TYPE_LABEL_KEYS } from '../InventoryItemCard'
import { CARD_BODY_CLASSNAME } from '../VirtualizedCardGrid'
import { Button, Checkbox, cn, Spinner } from '@heroui/react'
import Image from 'next/image'
import { GemIcon, LockIcon } from '@/shared/icons'
import { usePlatformStore } from '@/shared/stores/platformStore'

interface GemItemCardProps {
  item: GemItem
  // How many copies aren't locked in the Items tab
  available: number
  // `undefined` while it's being looked up, `null` if it couldn't be
  gems: number | null | undefined
  // Its market price, if the Items tab already knows it
  price: string | null
  isSelected: boolean
  isDisabled: boolean
  onToggleSelect: () => void
  onTurnIn: () => void
}

const chipClass = 'inline-flex h-5 items-center rounded-full px-2 text-[10px] font-semibold'

// One kind of item on the Gems tab, with what one copy is worth. Laid out like InventoryItemCard.
export const GemItemCard = ({
  item,
  available,
  gems,
  price,
  isSelected,
  isDisabled,
  onToggleSelect,
  onTurnIn,
}: GemItemCardProps) => {
  const { t } = useTranslation()
  const forceReducedMotion = usePlatformStore(state => state.forceReducedMotion) === true
  const typeLabelKey = ITEM_TYPE_LABEL_KEYS[item.itemType]
  const isLocked = available === 0
  const { foil } = item.valueKey
  const copies = item.assetIds.length

  return (
    <div className='relative h-full'>
      {foil && (
        <span
          aria-hidden='true'
          className={cn('holo-glow rounded-xl', forceReducedMotion && 'force-reduced-motion')}
        />
      )}
      <div
        className={cn(
          'relative flex h-full flex-col rounded-xl bg-surface',
          foil ? 'holo-card' : 'border border-border',
          foil && forceReducedMotion && 'force-reduced-motion',
          // Inset for the same reason as InventoryItemCard's
          isSelected && 'ring-2 ring-accent ring-inset',
        )}
      >
        <div className='flex h-10 items-center justify-between px-3 pt-3'>
          <Checkbox
            aria-label={item.name}
            isDisabled={isLocked || !gems}
            isSelected={isSelected}
            onChange={onToggleSelect}
          >
            <Checkbox.Content>
              <Checkbox.Control className='bg-field text-foreground hover:bg-field-hover'>
                <Checkbox.Indicator />
              </Checkbox.Control>
            </Checkbox.Content>
          </Checkbox>
          <span className='flex items-center gap-1.5 text-xs font-semibold text-muted tabular-nums'>
            {isLocked && (
              <LockIcon
                aria-label={t('dashboard.inventoryManager.filter.locked')}
                className='text-warning'
                fontSize={14}
              />
            )}
            {copies > 1 && `×${copies}`}
          </span>
        </div>

        <div className={cn(CARD_BODY_CLASSNAME, isLocked && 'opacity-50')}>
          <div className='flex size-24 shrink-0 items-center justify-center'>
            <Image
              alt={item.name}
              className='h-full w-full object-contain'
              height={96}
              src={item.image}
              width={96}
            />
          </div>
          <div className='flex min-w-0 flex-1 flex-col gap-1'>
            <span
              className='line-clamp-2 text-[13px] leading-snug font-semibold text-foreground'
              title={item.name}
            >
              {shortItemName(item.name)}
            </span>
            <span className='truncate text-xs text-muted' title={item.appName}>
              {item.appName}
            </span>
            <div className='mt-0.5 flex max-h-11 flex-wrap content-start gap-1 overflow-hidden'>
              {typeLabelKey && (
                <span className={cn(chipClass, 'bg-surface-secondary text-muted')}>
                  {t(typeLabelKey)}
                </span>
              )}
              {foil && (
                <span
                  className={cn(
                    chipClass,
                    'bg-linear-to-r from-rose-500/60 via-emerald-500/60 to-violet-500/60 text-white',
                  )}
                >
                  {t('dashboard.inventoryManager.filter.foil')}
                </span>
              )}
              {!item.isMarketable && (
                <span className={cn(chipClass, 'bg-warning/15 text-warning')}>
                  {t('dashboard.inventoryManager.gems.cantBeSold')}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className='mt-auto flex h-16 items-center gap-2 rounded-b-xl border-t border-border/70 bg-background/40 p-3'>
          <div className='flex min-w-0 flex-1 flex-col'>
            <span className='flex items-center gap-1.5 text-base font-bold tabular-nums'>
              <GemIcon aria-hidden className='shrink-0 text-accent' fontSize={17} />
              {gems === undefined ? (
                <Spinner aria-label='Looking up the gem value' size='sm' />
              ) : (
                (gems?.toLocaleString() ?? '?')
              )}
            </span>
            {price && <span className='truncate text-xs text-muted tabular-nums'>{price}</span>}
          </div>
          <Button
            className='shrink-0'
            isDisabled={isDisabled || isLocked || !gems}
            size='sm'
            variant='secondary'
            onPress={onTurnIn}
          >
            {t('dashboard.inventoryManager.gems.turnIn')}
          </Button>
        </div>
      </div>
    </div>
  )
}
