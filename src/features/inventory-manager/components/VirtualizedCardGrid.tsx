import type { ReactNode } from 'react'
import type { CellComponentProps } from 'react-window'
import { Fragment, useEffect, useRef, useState } from 'react'
import { Grid, useGridCallbackRef } from 'react-window'
import { BackToTopButton } from '@/shared/components/BackToTopButton'
import { useBackToTop } from '@/shared/hooks/useBackToTop'
import { useResponsiveColumnCount } from '@/shared/hooks/useGameGridColumns'

// Own copy of VirtualizedGameGrid's column-gap/padding constants and spacer-column padding trick
// (see that file's doc comment for why padding is baked into the grid's coordinate system instead
// of CSS padding) - not reused directly since that component is hard-typed to `OwnedGame[]` and
// sizes rows from a thumbnail aspect ratio, neither of which fits a fixed-content item card.
// Exported for InventorySkeleton, which lays its placeholder cards out on the same grid.
export const GAP = 16
export const PADDING = 24
// Wide enough for InventoryItemCard's side-by-side image + name, and its footer's price field
// (whose spin buttons are always visible, see InputField.tsx) next to a labelled List button.
export const CARD_TARGET_WIDTH = 260
// One frame's fallback before the hidden measurer below reports the card's real rendered height -
// avoids a 0-height Grid flash on first paint. Also InventorySkeleton's row height. Roughly
// InventoryItemCard's: action row + image + footer.
export const ESTIMATED_CARD_HEIGHT = 275
// The part of a card with the image and name. Tall enough for a name and chips of two lines each.
export const CARD_BODY_CLASSNAME = 'flex min-h-31 items-center gap-3 px-3 pt-1 pb-3'
// Top/bottom padding on the scrollable grid - shared with InventorySkeleton so its first row lands
// in the same place.
export const INVENTORY_GRID_PADDING_CLASSNAME = 'pt-[calc(var(--page-toolbar-height)+0.75rem)] pb-6'

// The bar above the Gems tab's cards - shared with InventorySkeleton
export const GEM_BAR_CLASSNAME =
  'page-content flex shrink-0 flex-col gap-4 pt-[calc(var(--page-toolbar-height)+0.25rem)]! pr-[calc(1.5rem+var(--scrollbar-size))]! pb-4!'

interface CellProps<T> {
  items: T[]
  realColumnCount: number
  cardWidth: number
  idOf: (item: T) => string
  renderCard: (item: T) => ReactNode
}

const Cell = <T,>({
  ariaAttributes,
  columnIndex,
  rowIndex,
  style,
  items,
  realColumnCount,
  cardWidth,
  idOf,
  renderCard,
}: CellComponentProps<CellProps<T>>) => {
  // Column 0 and the last column are PADDING-wide spacers, not real cards - see this file's top
  // comment.
  if (columnIndex === 0 || columnIndex === realColumnCount + 1) return null
  const item = items[rowIndex * realColumnCount + (columnIndex - 1)]
  if (!item) return null
  const height = (style.height as number) - GAP
  return (
    <div {...ariaAttributes} style={{ ...style, width: cardWidth, height }}>
      {/* The grid reuses a cell for whatever item lands in it. Without its own key, a card would keep
          showing the last item's image until the new one has loaded. */}
      <Fragment key={idOf(item)}>{renderCard(item)}</Fragment>
    </div>
  )
}

interface VirtualizedCardGridProps<T> {
  items: T[]
  idOf: (item: T) => string
  renderCard: (item: T) => ReactNode
  // What `renderCard` gives for `item`, but unable to do anything. Only used to measure.
  renderMeasuredCard: (item: T) => ReactNode
  emptyState: ReactNode
  className?: string
}

// Only draws the cards on screen - an inventory can run into the hundreds/thousands of items, the same
// "can realistically grow large" bar VirtualizedGameGrid was built for.
// Not built on VirtualizedGameGrid itself (hard-typed to `OwnedGame`,
// and its row height comes from a thumbnail aspect ratio that doesn't apply to these cards'
// fixed-content layout) - instead measures one off-screen clone of the first item's card via
// ResizeObserver to get a real `rowHeight` that tracks whatever the card actually renders
// (badge line, locale-length changes, etc.) rather than a hardcoded guess. That only works if every
// card is equally tall whatever is in it, or all rows change height when another item comes first - see
// CARD_BODY_CLASSNAME.
export const VirtualizedCardGrid = <T,>({
  items,
  idOf,
  renderCard,
  renderMeasuredCard,
  emptyState,
  className = INVENTORY_GRID_PADDING_CLASSNAME,
}: VirtualizedCardGridProps<T>) => {
  const containerRef = useRef<HTMLDivElement>(null)
  // Callback-ref-backed state, not a plain `useRef` + mount-once effect - the measurer div only
  // exists while `items.length > 0` (see below), so its own ResizeObserver needs to reattach every
  // time that element is recreated, not just once. Same fix as containerRef staying permanently
  // mounted below, applied to this narrower case.
  const [measureEl, setMeasureEl] = useState<HTMLDivElement | null>(null)
  const [cardHeight, setCardHeight] = useState(ESTIMATED_CARD_HEIGHT)
  const [gridApi, setGridApi] = useGridCallbackRef()
  const { setScrollElement, isVisible, scrollToTop } = useBackToTop()
  useEffect(() => setScrollElement(gridApi?.element ?? null), [gridApi, setScrollElement])
  const {
    width,
    height,
    usableWidth,
    columnCount: realColumnCount,
  } = useResponsiveColumnCount(containerRef, { max: 10, targetCardWidth: CARD_TARGET_WIDTH })
  const cardWidth = (usableWidth - GAP * (realColumnCount - 1)) / realColumnCount
  const rowHeight = cardHeight + GAP
  const rowCount = Math.ceil(items.length / realColumnCount)

  useEffect(() => {
    if (!measureEl) return
    const observer = new ResizeObserver(([entry]) => setCardHeight(entry.contentRect.height))
    observer.observe(measureEl)
    return () => observer.disconnect()
  }, [measureEl])

  return (
    // Always mounted regardless of items.length, even for the empty-state branch below - unlike
    // measureEl, `useResponsiveColumnCount`'s ResizeObserver effect is keyed on the stable
    // `containerRef` object itself (see that hook), not the DOM node it points to, so it only ever
    // attaches once. Unmounting this div whenever a filter produced zero results (the previous
    // shape - an early return above this point) orphaned that observer permanently once the div
    // remounted with a filter change, freezing `width` forever and leaving the grid empty even
    // after items reappeared. No horizontal padding here (or on Grid) - see this file's top
    // comment. `h-full w-full` only, so react-window's own scrollbar sits flush against this
    // container's true edge.
    <div ref={containerRef} className='relative h-full w-full'>
      {items.length > 0 && (
        // Off-screen, inert clone of the first item's card, purely for the ResizeObserver above to
        // measure a real `rowHeight` from - never visible or interactive.
        <div
          ref={setMeasureEl}
          aria-hidden
          className='pointer-events-none invisible absolute top-0 left-0 -z-10'
          style={{ width: cardWidth > 0 ? cardWidth : undefined }}
        >
          {renderMeasuredCard(items[0])}
        </div>
      )}
      {items.length === 0
        ? emptyState
        : width > 0 && (
            <Grid<CellProps<T>>
              cellComponent={Cell}
              // Its first frame's size - see useResponsiveColumnCount
              defaultHeight={height}
              defaultWidth={width}
              cellProps={{ items, realColumnCount, cardWidth, idOf, renderCard }}
              // By default the toolbar offset plus the filter rail's own 0.75rem
              // (FILTER_PANEL_CLASSNAME), so the first row lines up with the search field beside it
              // instead of sitting right under the toolbar - and leaves room for a foil card's glow
              // above the first row.
              className={className}
              columnCount={realColumnCount + 2}
              gridRef={setGridApi}
              columnWidth={index => {
                if (index === 0 || index === realColumnCount + 1) return PADDING
                // Every card but the last in a row has a gap after it
                return index === realColumnCount ? cardWidth : cardWidth + GAP
              }}
              rowCount={rowCount}
              rowHeight={rowHeight}
              style={{ height: '100%', width: '100%' }}
            />
          )}
      {items.length > 0 && <BackToTopButton visible={isVisible} onPress={scrollToTop} />}
    </div>
  )
}
