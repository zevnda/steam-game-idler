import type { FilterKey } from '../components/InventoryFilterPanel'
import type { GemItem } from '../types'
import type { useGems } from './useGems'
import { useCallback, useMemo, useState } from 'react'
import { matchesSearch, matchesType } from '../utils/itemFilters'
import { gemValueIdOf } from './useGems'
import { useSortPreferencesStore } from '@/shared/stores/sortPreferencesStore'

// What the Gems tab shows and what's selected in it: search, filters and sorting over the inventory.
export const useGemList = (
  { inventory, values, isLookingUp }: ReturnType<typeof useGems>,
  isLocked: (assetId: string) => boolean,
) => {
  const sortStyle = useSortPreferencesStore(state => state.gems)
  const setSortPreference = useSortPreferencesStore(state => state.setSortPreference)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterValues, setFilterValues] = useState<Set<FilterKey>>(new Set())
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  const unlockedCopies = useCallback(
    (item: GemItem) => item.assetIds.filter(assetId => !isLocked(assetId)),
    [isLocked],
  )
  const canTurnIn = useCallback(
    (item: GemItem) => Boolean(values[gemValueIdOf(item)]) && unlockedCopies(item).length > 0,
    [values, unlockedCopies],
  )

  // The values come in a few at a time. Until the last one is in, nothing is sorted by them or left out
  // because of them, or the cards would keep moving around. `null` stands for "not yet".
  const finalValues = isLookingUp ? null : values

  const items = useMemo(() => {
    const list = (inventory?.items ?? []).filter(item => {
      // What isn't worth any gems can't be turned in
      if (finalValues?.[gemValueIdOf(item)] === 0) return false
      if (!matchesSearch(searchQuery, item.name, item.appName)) return false
      if (!matchesType(filterValues, item.itemType, item.valueKey.foil)) return false
      // Hidden unless asked for, like on the Items tab
      if (filterValues.has('locked') !== (unlockedCopies(item).length === 0)) return false
      if (filterValues.has('dupes') && item.assetIds.length < 2) return false
      if (filterValues.has('unsellable') && item.isMarketable) return false
      if (filterValues.has('selected') && !selectedIds.has(item.id)) return false
      return true
    })
    const byName = (a: GemItem, b: GemItem) => a.name.localeCompare(b.name)
    const byGame = (a: GemItem, b: GemItem) => a.appName.localeCompare(b.appName) || byName(a, b)
    const gemsOf = (item: GemItem) => finalValues?.[gemValueIdOf(item)] ?? -1
    switch (sortStyle) {
      case 'name-asc':
        return list.sort(byName)
      case 'name-desc':
        return list.sort((a, b) => byName(b, a))
      case 'game-asc':
        return list.sort(byGame)
      case 'game-desc':
        return list.sort((a, b) => byGame(b, a))
      default:
        return list.sort((a, b) => gemsOf(b) - gemsOf(a) || byGame(a, b))
    }
  }, [inventory, finalValues, searchQuery, filterValues, unlockedCopies, selectedIds, sortStyle])

  // Also the ones the search or a filter hides, so items can be picked over several searches. All of
  // them are listed again before anything is turned in.
  const selectedItems = useMemo(
    () => (inventory?.items ?? []).filter(item => selectedIds.has(item.id) && canTurnIn(item)),
    [inventory, selectedIds, canTurnIn],
  )
  const selectableItems = useMemo(() => items.filter(canTurnIn), [items, canTurnIn])

  const toggleSelect = useCallback((item: GemItem) => {
    setSelectedIds(previous => {
      const next = new Set(previous)
      if (!next.delete(item.id)) next.add(item.id)
      return next
    })
  }, [])

  // Only what's showing. Unselects it if all of it is selected already.
  const toggleSelectAll = () => {
    const isEverySelected = selectableItems.every(item => selectedIds.has(item.id))
    setSelectedIds(previous => {
      const next = new Set(previous)
      for (const { id } of selectableItems) {
        if (isEverySelected) next.delete(id)
        else next.add(id)
      }
      return next
    })
  }

  return {
    items,
    isFiltered: searchQuery.trim() !== '' || filterValues.size > 0,
    unlockedCopies,
    selectedIds,
    selectedItems,
    selectableItems,
    toggleSelect,
    toggleSelectAll,
    clearSelection: () => setSelectedIds(new Set()),
    searchQuery,
    setSearchQuery,
    filterValues,
    setFilterValues,
    sortStyle,
    setSortStyle: (style: typeof sortStyle) => setSortPreference('gems', style),
  }
}
