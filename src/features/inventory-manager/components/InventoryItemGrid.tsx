import type { InventoryItem } from '../types'
import { useTranslation } from 'react-i18next'
import { InventoryItemCard } from './InventoryItemCard'
import { VirtualizedCardGrid } from './VirtualizedCardGrid'
import { EmptyState, Typography } from '@heroui/react'
import { SearchIcon } from '@/shared/icons'

interface CardCallbacks {
  currency: string
  isLocked: (assetid: string) => boolean
  isSelected: (assetid: string) => boolean
  priceValueFor: (assetid: string) => number
  isFetchingPriceFor: (marketHashName: string) => boolean
  isListing: boolean
  isBusy: boolean
  getSellerAmount: (price: number) => Promise<number | null>
  onToggleLock: (assetid: string) => void
  onToggleSelect: (assetid: string) => void
  onPriceChange: (assetid: string, value: number) => void
  onListSingle: (item: InventoryItem) => void
  onOpenPriceModal: (item: InventoryItem) => void
}

interface InventoryItemGridProps extends CardCallbacks {
  items: InventoryItem[]
}

const renderCard = (item: InventoryItem, callbacks: CardCallbacks) => (
  <InventoryItemCard
    currency={callbacks.currency}
    getSellerAmount={callbacks.getSellerAmount}
    isFetchingPrice={callbacks.isFetchingPriceFor(item.marketHashName)}
    isListing={callbacks.isListing}
    isBusy={callbacks.isBusy}
    isLocked={callbacks.isLocked(item.assetid)}
    isSelected={callbacks.isSelected(item.assetid)}
    item={item}
    priceValue={callbacks.priceValueFor(item.assetid)}
    onListSingle={() => callbacks.onListSingle(item)}
    onOpenPriceModal={() => callbacks.onOpenPriceModal(item)}
    onPriceChange={value => callbacks.onPriceChange(item.assetid, value)}
    onToggleLock={() => callbacks.onToggleLock(item.assetid)}
    onToggleSelect={() => callbacks.onToggleSelect(item.assetid)}
  />
)

export const InventoryItemGrid = ({ items, ...callbacks }: InventoryItemGridProps) => {
  const { t } = useTranslation()
  return (
    <VirtualizedCardGrid
      emptyState={
        <EmptyState className='flex h-full flex-col items-center justify-center gap-2 p-8 text-center'>
          <SearchIcon fontSize={40} />
          <Typography type='h3'>{t('dashboard.inventoryManager.empty.title')}</Typography>
          <Typography color='muted' type='body-sm'>
            {t('dashboard.inventoryManager.empty.description')}
          </Typography>
        </EmptyState>
      }
      idOf={item => item.assetid}
      items={items}
      renderCard={item => renderCard(item, callbacks)}
      renderMeasuredCard={item =>
        renderCard(item, {
          ...callbacks,
          isFetchingPriceFor: () => false,
          isListing: false,
          isLocked: () => false,
          isSelected: () => false,
          priceValueFor: () => 0,
          onListSingle: () => {},
          onOpenPriceModal: () => {},
          onPriceChange: () => {},
          onToggleLock: () => {},
          onToggleSelect: () => {},
        })
      }
    />
  )
}
