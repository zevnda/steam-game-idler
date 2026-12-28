import type { GameCardStyle } from '@/shared/stores/gameCardStyleStore'

// An ad (AdCard.tsx) takes the place of the first two game cards in a grid, which is what gives a
// 300x250 picture room at close to its real size: side by side for tall cards, one above the other for
// wide ones.
export const isAdTall = (style: GameCardStyle) => style === 'banner'

export const AD_CARD_COUNT = 2

// Which game goes in a place in the grid, counted row by row, or null for one the ad covers.
export function gameIndexAt(place: number, columnCount: number, isTall: boolean) {
  if (place === 0 || place === (isTall ? columnCount : 1)) return null
  return isTall && place < columnCount ? place - 1 : place - AD_CARD_COUNT
}
