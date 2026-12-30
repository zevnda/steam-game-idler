import { useRef } from 'react'
import {
  BOOSTER_FILTERS,
  FILTER_PANEL_CLASSNAME,
  GEM_FILTERS,
  ITEM_FILTERS,
} from './InventoryFilterPanel'
import {
  CARD_BODY_CLASSNAME,
  CARD_TARGET_WIDTH,
  ESTIMATED_CARD_HEIGHT,
  GAP,
  GEM_BAR_CLASSNAME,
  INVENTORY_GRID_PADDING_CLASSNAME,
  PADDING,
} from './VirtualizedCardGrid'
import { cn, Skeleton } from '@heroui/react'
import {
  GAME_GRID_SCROLLBAR_WIDTH,
  useResponsiveColumnCount,
} from '@/shared/hooks/useGameGridColumns'

// Varied so the placeholder filter labels don't read as one repeated block
const FILTER_LABEL_WIDTHS = ['w-24', 'w-10', 'w-24', 'w-20', 'w-24', 'w-14', 'w-20', 'w-18', 'w-14']

const FILTERS = { items: ITEM_FILTERS, gems: GEM_FILTERS, boosters: BOOSTER_FILTERS }

// The loading state for InventoryManagerPage: the filter rail and a grid of item cards, each laid
// out like the real thing (InventoryFilterPanel, InventoryItemGrid, InventoryItemCard), so the page
// keeps its shape when the real content swaps in. Where the real components' sizes live in
// constants, they're imported rather than copied - keep the rest in step if a card's layout
// changes. The other tabs have their own filters, and a bar above their cards.
export const InventorySkeleton = ({ tab = 'items' }: { tab?: 'items' | 'gems' | 'boosters' }) => (
  <div className='flex min-h-0 flex-1'>
    <div className={FILTER_PANEL_CLASSNAME}>
      {/* Search */}
      <Skeleton className='h-10 w-full rounded-full' />
      {/* "Sort by" and its dropdown */}
      <div className='flex flex-col gap-1.5'>
        <div className='flex h-4 items-center px-1'>
          <Skeleton className='h-2.5 w-14 rounded-full' />
        </div>
        <Skeleton className='h-10 w-full rounded-full' />
      </div>
      <div className='h-px bg-border' />
      {/* "Filter" and its rows */}
      <div className='flex flex-col gap-1'>
        <div className='flex h-4 items-center px-1'>
          <Skeleton className='h-2.5 w-12 rounded-full' />
        </div>
        {Array.from({ length: FILTERS[tab].length }, (_, index) => (
          <div key={index} className='flex items-center gap-2.5 px-2.5 py-2'>
            <Skeleton className='size-4 shrink-0 rounded-md' />
            <div className='flex h-5 items-center'>
              <Skeleton
                className={`h-3 rounded-full ${FILTER_LABEL_WIDTHS[index % FILTER_LABEL_WIDTHS.length]}`}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
    {tab !== 'items' ? (
      <div className='flex min-h-0 min-w-0 flex-1 flex-col'>
        <div className={GEM_BAR_CLASSNAME}>
          <Skeleton className='h-18.5 w-full rounded-2xl' />
        </div>
        <ItemGridSkeleton className='pt-1 pb-6' />
      </div>
    ) : (
      <ItemGridSkeleton hasPrice className={INVENTORY_GRID_PADDING_CLASSNAME} />
    )}
  </div>
)

// Same column count and spacing as InventoryItemGrid. The real grid is react-window's, with
// a PADDING spacer and the scrollbar on the right.
const ItemGridSkeleton = ({ className, hasPrice }: { className: string; hasPrice?: boolean }) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const { height, columnCount } = useResponsiveColumnCount(containerRef, {
    max: 10,
    targetCardWidth: CARD_TARGET_WIDTH,
  })
  // Enough rows to fill the visible height, plus one so the bottom edge is never empty
  const rowCount = Math.ceil(height / (ESTIMATED_CARD_HEIGHT + GAP)) + 1

  return (
    <div ref={containerRef} className='min-h-0 flex-1 overflow-hidden'>
      <div
        className={cn('grid', className)}
        style={{
          gap: GAP,
          gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
          paddingLeft: PADDING,
          paddingRight: PADDING + GAME_GRID_SCROLLBAR_WIDTH,
        }}
      >
        {height > 0 &&
          Array.from({ length: columnCount * rowCount }, (_, index) => (
            <ItemCardSkeleton key={index} hasPrice={hasPrice} />
          ))}
      </div>
    </div>
  )
}

// InventoryItemCard's layout, each line kept at the real element's height so the card is the same
// size: the checkbox/action row, the 96px image beside its name, game and type chip, then the
// price footer (its 28px "Get market price" row, the price field and the List button).
const ItemCardSkeleton = ({ hasPrice }: { hasPrice?: boolean }) => (
  <div className='flex flex-col rounded-xl border border-border bg-surface'>
    <div className='flex h-10 items-center gap-2 px-3 pt-3'>
      <Skeleton className='size-4 rounded-md' />
      <Skeleton className='ml-auto size-5 rounded-full' />
      <Skeleton className='size-5 rounded-full' />
    </div>
    <div className={CARD_BODY_CLASSNAME}>
      <Skeleton className='size-24 shrink-0 rounded-xl' />
      <div className='flex min-w-0 flex-1 flex-col gap-2'>
        <Skeleton className='h-3.5 w-4/5 rounded-full' />
        <Skeleton className='h-3 w-3/5 rounded-full' />
        <Skeleton className='mt-0.5 h-5 w-12 rounded-full' />
      </div>
    </div>
    <div className='flex flex-col gap-2 rounded-b-xl border-t border-border/70 bg-background/40 p-3'>
      <Skeleton className='h-7 w-full rounded-md' />
      <div className='flex items-center gap-1.5'>
        <Skeleton className='h-10 min-w-0 flex-1 rounded-full' />
        <Skeleton className='h-10 w-18 shrink-0 rounded-full' />
      </div>
      {/* "You receive", which is empty until there's a price */}
      {hasPrice && <div className='h-4' />}
    </div>
  </div>
)
