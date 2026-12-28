import type { TranslationKey } from '@/i18n'
import type { OwnedGameSortStyle } from '@/shared/utils/sortOwnedGames'
import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { RiSearchLine } from 'react-icons/ri'
import {
  TbAward,
  TbBox,
  TbCalendarRepeat,
  TbCards,
  TbCheck,
  TbCopy,
  TbLock,
  TbMoodSmile,
  TbPhoto,
  TbSparkles,
  TbSquareCheck,
  TbTag,
  TbTagOff,
  TbX,
} from 'react-icons/tb'
import { cn, InputGroup, Typography } from '@heroui/react'
import { GameSortSelect } from '@/shared/components/GameSortSelect'
import { OWNED_GAME_SORT_LABEL_KEYS } from '@/shared/utils/sortOwnedGames'

export type SortStyle = 'name-asc' | 'name-desc' | 'game-asc' | 'game-desc' | 'badge-desc'
// The Gems tab's
export type GemSortStyle = Exclude<SortStyle, 'badge-desc'> | 'gems-desc'

// The Boosters tab's: the same as every other games list, and the price
export type BoosterSortStyle = OwnedGameSortStyle | 'gems-asc'

export const SORT_STYLES: SortStyle[] = [
  'name-asc',
  'name-desc',
  'game-asc',
  'game-desc',
  'badge-desc',
]

export const GEM_SORT_STYLES: GemSortStyle[] = [
  'gems-desc',
  'name-asc',
  'name-desc',
  'game-asc',
  'game-desc',
]

type AnySortStyle = SortStyle | GemSortStyle | BoosterSortStyle

// 'name-asc'/'name-desc' reuse the shared common.sort keys instead of duplicating the string here.
const SORT_STYLE_LABEL_KEYS: Record<AnySortStyle, TranslationKey> = {
  'name-asc': 'common.sort.nameAsc',
  'name-desc': 'common.sort.nameDesc',
  'game-asc': 'dashboard.inventoryManager.sort.game-asc',
  'game-desc': 'dashboard.inventoryManager.sort.game-desc',
  'badge-desc': 'dashboard.inventoryManager.sort.badge-desc',
  'gems-desc': 'dashboard.inventoryManager.tabs.gems',
  'gems-asc': 'dashboard.inventoryManager.tabs.gems',
  ...OWNED_GAME_SORT_LABEL_KEYS,
}

export type FilterKey =
  | 'cards'
  | 'foil'
  | 'backgrounds'
  | 'emoticons'
  | 'boosters'
  | 'sale'
  | 'dupes'
  | 'badge'
  | 'unsellable'
  | 'daily'
  | 'locked'
  | 'selected'

interface InventoryFilterPanelProps<Style extends AnySortStyle> {
  sortStyles: Style[]
  filterKeys: FilterKey[]
  isDisabled: boolean
  searchQuery: string
  onSearchQueryChange: (value: string) => void
  sortStyle: Style
  onSortStyleChange: (style: Style) => void
  filterValues: Set<FilterKey>
  onFilterValuesChange: (next: Set<FilterKey>) => void
}

interface FilterOption {
  key: FilterKey
  labelKey: TranslationKey
  icon: ComponentType<{ fontSize?: number; className?: string }>
}

// In the order they're listed
const FILTER_OPTIONS: FilterOption[] = [
  { key: 'cards', labelKey: 'dashboard.inventoryManager.filter.cards', icon: TbCards },
  { key: 'foil', labelKey: 'dashboard.inventoryManager.filter.foil', icon: TbSparkles },
  {
    key: 'backgrounds',
    labelKey: 'dashboard.inventoryManager.filter.backgrounds',
    icon: TbPhoto,
  },
  {
    key: 'emoticons',
    labelKey: 'dashboard.inventoryManager.filter.emoticons',
    icon: TbMoodSmile,
  },
  { key: 'boosters', labelKey: 'dashboard.inventoryManager.filter.boosters', icon: TbBox },
  { key: 'sale', labelKey: 'dashboard.inventoryManager.filter.sale', icon: TbTag },
  { key: 'dupes', labelKey: 'dashboard.inventoryManager.filter.dupes', icon: TbCopy },
  { key: 'badge', labelKey: 'dashboard.inventoryManager.filter.badge', icon: TbAward },
  {
    key: 'unsellable',
    labelKey: 'dashboard.inventoryManager.gems.cantBeSold',
    icon: TbTagOff,
  },
  {
    key: 'daily',
    labelKey: 'dashboard.inventoryManager.boosters.daily',
    icon: TbCalendarRepeat,
  },
  { key: 'locked', labelKey: 'dashboard.inventoryManager.filter.locked', icon: TbLock },
  { key: 'selected', labelKey: 'dashboard.inventoryManager.filter.selected', icon: TbSquareCheck },
]

// Shared with InventorySkeleton, so the loading state's rail has the same width and spacing.
export const FILTER_PANEL_CLASSNAME =
  'inventory-filter-panel flex h-full w-56 shrink-0 flex-col gap-4 overflow-y-auto overflow-x-hidden border-r border-border pb-4 pl-6 pr-4 pt-[calc(var(--page-toolbar-height)+0.75rem)]'

export const ITEM_FILTERS: FilterKey[] = [
  'cards',
  'foil',
  'backgrounds',
  'emoticons',
  'boosters',
  'sale',
  'dupes',
  'badge',
  'locked',
  'selected',
]

export const BOOSTER_FILTERS: FilterKey[] = ['daily', 'selected']

// Without what can't be turned into gems
export const GEM_FILTERS: FilterKey[] = [
  'cards',
  'foil',
  'backgrounds',
  'emoticons',
  'dupes',
  'unsellable',
  'locked',
  'selected',
]

// Left rail: sort (single-select, `GameSortSelect` - the same dropdown every other list page's
// sort control uses) and type/attribute filters (multi-select, vertically-stacked toggle rows -
// there's no single-select `Select` equivalent for a multi-select set, and unlike sort this is
// inherently a "several can be active at once" interaction, not a "pick one" interaction, so it
// stays its own row-list shape rather than being forced into the same widget). Mirrors `main`'s
// `FilterPanel` scope (sort + type/foil/dupes/badge/locked filters), restyled to this rewrite's
// `Typography`/`cn` conventions.
export const InventoryFilterPanel = <Style extends AnySortStyle>({
  sortStyles,
  filterKeys,
  isDisabled,
  searchQuery,
  onSearchQueryChange,
  sortStyle,
  onSortStyleChange,
  filterValues,
  onFilterValuesChange,
}: InventoryFilterPanelProps<Style>) => {
  const { t } = useTranslation()
  // Its own step, since `t` can't work out the type of a key looked up by a generic
  const sortLabelKeyOf = (style: AnySortStyle) => SORT_STYLE_LABEL_KEYS[style]

  const toggleFilter = (key: FilterKey) => {
    const next = new Set(filterValues)
    if (next.has(key)) {
      next.delete(key)
    } else {
      next.add(key)
    }
    onFilterValuesChange(next)
  }

  return (
    <div className={FILTER_PANEL_CLASSNAME}>
      <InputGroup className='rounded-full' isDisabled={isDisabled}>
        <InputGroup.Prefix>
          <RiSearchLine className='text-muted' fontSize={16} />
        </InputGroup.Prefix>
        <InputGroup.Input
          placeholder={t('common.search.placeholder')}
          value={searchQuery}
          onChange={event => onSearchQueryChange(event.target.value)}
        />
        {searchQuery && (
          <InputGroup.Suffix>
            <button type='button' onClick={() => onSearchQueryChange('')}>
              <TbX fontSize={16} />
            </button>
          </InputGroup.Suffix>
        )}
      </InputGroup>

      <div className='flex flex-col gap-1.5'>
        <Typography
          className='px-1 uppercase tracking-wide'
          color='muted'
          type='body-xs'
          weight='semibold'
        >
          {t('dashboard.inventoryManager.sort.label')}
        </Typography>
        <GameSortSelect
          ariaLabel={t('dashboard.inventoryManager.sort.label')}
          className='w-full'
          isDisabled={isDisabled}
          options={sortStyles.map(style => ({
            id: style,
            label: t(sortLabelKeyOf(style)),
          }))}
          value={sortStyle}
          onChange={onSortStyleChange}
        />
      </div>

      <div className='h-px bg-border' />

      <div className='flex flex-col gap-1'>
        <Typography
          className='px-1 uppercase tracking-wide'
          color='muted'
          type='body-xs'
          weight='semibold'
        >
          {t('dashboard.inventoryManager.filter.label')}
        </Typography>
        {FILTER_OPTIONS.filter(({ key }) => filterKeys.includes(key)).map(option => {
          const isActive = filterValues.has(option.key)
          const Icon = option.icon
          return (
            <button
              key={option.key}
              className={cn(
                'flex select-none items-center gap-2.5 rounded-lg px-2.5 py-2 text-left duration-150',
                isDisabled ? 'opacity-40' : 'cursor-pointer active:scale-[0.98]',
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted hover:bg-surface-hover hover:text-foreground',
              )}
              disabled={isDisabled}
              type='button'
              onClick={() => toggleFilter(option.key)}
            >
              <Icon className='shrink-0' fontSize={16} />
              {/* Wraps rather than truncating - a vertical list with nothing to align against,
                  so a longer locale's label just makes its own row taller. `min-w-0` +
                  `wrap-break-word` let a single long compound word break too, instead of
                  pushing the check icon out of the panel. */}
              <span className='min-w-0 grow wrap-break-word text-sm font-medium'>
                {t(option.labelKey)}
              </span>
              {isActive && <TbCheck className='shrink-0' fontSize={16} />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
