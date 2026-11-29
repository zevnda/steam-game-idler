import { rankedSearch } from './rankedSearch'
import Fuse from 'fuse.js'

// Structural, not `OwnedGame` specifically - favorites/achievement-unlocker queue entries
// (`FavoriteEntry`/`AchievementUnlockerEntry`, Step 2) have the same `appId`/`name` shape but
// aren't the same nominal type, so this is generic over anything that looks like a game rather
// than requiring a full `OwnedGame` (which also carries `playtimeForeverMinutes` neither of those
// entry types has).
interface Searchable {
  appId: number
  name?: string | null
}

// Help's FAQ search. Plain Fuse rather than `rankedSearch`: the targets are sentences, not titles,
// so a typo or a differently worded phrase should still find the answer, and there's no single
// "exact title" a user is trying to land on. Strict threshold because answers are long, and
// `ignoreLocation` gives a loose pattern a lot of text to match something unrelated in. A match in
// the question counts for more than one in the answer.
export function searchFaq<T extends { question: string; answer: string }>(
  items: T[],
  query: string,
) {
  return new Fuse(items, {
    keys: [
      { name: 'question', weight: 0.7 },
      { name: 'answer', weight: 0.3 },
    ],
    threshold: 0.25,
    ignoreLocation: true,
    minMatchCharLength: 2,
  })
    .search(query.trim())
    .map(result => result.item)
}

// Every game-shaped search (games list, favorites/achievement-unlocker/auto-idle/card-farming
// browse tabs, the search modal's live results). Matches the display name, or the AppID for an
// all-digits query. Returns best matches first, keeping the input order within each tier - so
// pages sort with their sort option first and search the sorted list, not the other way round
// (see `rankedSearch`).
export function searchGames<T extends Searchable>(games: T[], query: string) {
  return rankedSearch(games, query, {
    fields: game => [game.name],
    numericId: game => game.appId,
  })
}
