import type { BoosterGame } from '../../types'
import { useTranslation } from 'react-i18next'
import { TbCalendarRepeat, TbClock, TbDiamond } from 'react-icons/tb'
import { Button, Checkbox, cn } from '@heroui/react'
import { AppTooltip } from '@/shared/components/AppTooltip'
import { GameThumbnail } from '@/shared/components/GameThumbnail'

interface BoosterGameCardProps {
  game: BoosterGame
  canAfford: boolean
  isSelected: boolean
  isDaily: boolean
  isDisabled: boolean
  onToggleSelect: () => void
  onToggleDaily: () => void
  onMake: () => void
}

// One game on the Boosters tab, with what its pack costs, or when the next one can be made.
export const BoosterGameCard = ({
  game,
  canAfford,
  isSelected,
  isDaily,
  isDisabled,
  onToggleSelect,
  onToggleDaily,
  onMake,
}: BoosterGameCardProps) => {
  const { t, i18n } = useTranslation()
  const { isAvailable, availableAtMs } = game
  const dailyLabel = t('dashboard.inventoryManager.boosters.daily')
  const nextPack =
    availableAtMs === null
      ? t('dashboard.inventoryManager.boosters.alreadyMade')
      : new Intl.DateTimeFormat(i18n.language, {
          weekday: 'short',
          hour: 'numeric',
          minute: '2-digit',
        }).format(availableAtMs)

  return (
    <div
      className={cn(
        'flex h-full flex-col rounded-xl border border-border bg-surface',
        // Inset for the same reason as InventoryItemCard's
        isSelected && 'ring-2 ring-accent ring-inset',
      )}
    >
      <div className='flex h-10 items-center justify-between px-3 pt-3'>
        <Checkbox
          aria-label={game.name}
          isDisabled={!isAvailable}
          isSelected={isSelected}
          onChange={onToggleSelect}
        >
          <Checkbox.Content>
            <Checkbox.Control className='bg-field text-foreground hover:bg-field-hover'>
              <Checkbox.Indicator />
            </Checkbox.Control>
          </Checkbox.Content>
        </Checkbox>
        <AppTooltip.Root>
          <AppTooltip.Trigger>
            <button
              aria-label={dailyLabel}
              aria-pressed={isDaily}
              className={cn(
                'flex size-7 cursor-pointer items-center justify-center rounded-full outline-none duration-150 focus-visible:ring-2 focus-visible:ring-focus',
                isDaily
                  ? 'bg-accent/15 text-accent'
                  : 'text-muted hover:bg-surface-hover hover:text-foreground',
              )}
              type='button'
              onClick={onToggleDaily}
            >
              <TbCalendarRepeat fontSize={16} />
            </button>
          </AppTooltip.Trigger>
          <AppTooltip.Content>{dailyLabel}</AppTooltip.Content>
        </AppTooltip.Root>
      </div>
      <div className={cn('flex flex-col gap-2 px-3 pt-2 pb-3', !isAvailable && 'opacity-50')}>
        <GameThumbnail appId={game.appId} name={game.name} />
        <span className='truncate text-[13px] font-semibold' title={game.name}>
          {game.name}
        </span>
      </div>
      <div className='mt-auto flex h-16 items-center justify-between gap-2 rounded-b-xl border-t border-border/70 bg-background/40 p-3'>
        {isAvailable ? (
          <span
            className={cn(
              'flex items-center gap-1.5 text-base font-bold tabular-nums',
              !canAfford && 'text-muted',
            )}
          >
            <TbDiamond aria-hidden className='shrink-0 text-accent' fontSize={17} />
            {game.price.toLocaleString()}
          </span>
        ) : (
          <span className='flex min-w-0 items-center gap-1.5 text-xs font-semibold text-muted'>
            <TbClock aria-hidden className='shrink-0' fontSize={16} />
            {nextPack}
          </span>
        )}
        <Button
          className='shrink-0'
          isDisabled={isDisabled || !isAvailable || !canAfford}
          size='sm'
          variant='secondary'
          onPress={onMake}
        >
          {t('dashboard.inventoryManager.boosters.make')}
        </Button>
      </div>
    </div>
  )
}
