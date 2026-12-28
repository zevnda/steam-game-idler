import type { FilterKey } from '../components/InventoryFilterPanel'

// Steam's `item_class_N` tag behind each of the type filters
const TYPE_FILTER_TO_ITEM_TYPE: Partial<Record<FilterKey, string>> = {
  cards: 'item_class_2',
  backgrounds: 'item_class_3',
  emoticons: 'item_class_4',
  boosters: 'item_class_5',
  sale: 'item_class_10',
}

export const matchesSearch = (searchQuery: string, name: string, appName: string) => {
  const query = searchQuery.trim().toLowerCase()
  return name.toLowerCase().includes(query) || appName.toLowerCase().includes(query)
}

// The type filters and Foil add to each other: Backgrounds + Foil shows every background and every foil.
export const matchesType = (filterValues: Set<FilterKey>, itemType: string, isFoil: boolean) => {
  const itemTypes = [...filterValues].flatMap(key => TYPE_FILTER_TO_ITEM_TYPE[key] ?? [])
  if (itemTypes.length === 0 && !filterValues.has('foil')) return true
  return itemTypes.includes(itemType) || (filterValues.has('foil') && isFoil)
}

// Steam ends some names with what the item is, which its card already shows as a chip
export const shortItemName = (name: string) =>
  name
    .replace(/\s*\((?:Foil )?(?:Trading Card|Profile Background)(?: - Foil)?\)\s*$/i, '')
    .trim() || name
