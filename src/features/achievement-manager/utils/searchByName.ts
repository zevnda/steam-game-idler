import { rankedSearch } from '@/shared/search/rankedSearch'

interface NamedItem {
  name: string
}

// Achievement and stat names inside the achievement manager overlay. Same ranked matching as the
// games search, applied to the display name only (`AchievementDto`/`StatDto` have no numeric id
// worth matching). Callers sort first and search the sorted list, so the best matches lead and
// the chosen sort holds within each group.
export function searchByName<T extends NamedItem>(items: T[], query: string) {
  return rankedSearch(items, query, { fields: item => [item.name] })
}
