import Fuse from 'fuse.js'

// Ranked name search shared by every list search in the app (games lists, the search modal's live
// results, achievement/stat names). Earlier versions handed everything to Fuse with a loose
// threshold, which let a short query match with a typo anywhere in a title: "hob" matched "Ho"
// in Horizon, House of Ashes, Oblivion and 200+ others in a 250-game library, and because every
// page then re-sorted the results by its own sort option, the one exact match ended up buried.
//
// So matching is now strict first, fuzzy last:
// - A result must contain the query as typed (after normalizing case, accents and punctuation),
//   as words in any order, squashed together ("witcher3"), or as initials ("gta").
// - Results are grouped into tiers, best first (`Tier` below). Within a tier the input order is
//   kept, so a caller that sorts *before* searching gets the best matches on top and its own sort
//   order inside each group.
// - Typo tolerance (Fuse) only runs when nothing matched strictly, and only for queries long
//   enough that a one-letter slip isn't most of the query. Those results come back closest
//   first, since there's no exact match whose position the caller's order needs to respect.

const Tier = {
  Exact: 0,
  Prefix: 1,
  WordPrefix: 2,
  Substring: 3,
  AllWords: 4,
  Initials: 5,
} as const

// Below this length a one-character typo is a third or more of the query, so a fuzzy match is
// mostly noise ("hob" with one error matches anything containing "ho", "ob" or "hb").
const FUZZY_MIN_QUERY_LENGTH = 4
// Fuse scores 0 (perfect) to 1. At 0.3 roughly one wrong, missing or extra letter per four is
// tolerated - enough for "witchr" or "skyrmi", not enough to wander into unrelated titles.
const FUZZY_THRESHOLD = 0.3

// Trademark-style symbols are dropped before NFKD, which would otherwise expand "™" into a letter
// pair glued onto the word before it ("Portal™" -> "portaltm").
const SYMBOLS = /[™®©℠]/g
const COMBINING_MARKS = /\p{M}/gu
// Apostrophes join rather than split, so "assassins" finds "Assassin's Creed".
const APOSTROPHES = /['‘’`´]/g
const SEPARATORS = /[^\p{L}\p{N}]+/gu

export const normalizeSearchText = (text: string) =>
  text
    .replace(SYMBOLS, '')
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(APOSTROPHES, '')
    .replace(SEPARATORS, ' ')
    .trim()

interface PreparedText {
  text: string
  words: string[]
  compact: string
  initials: string
}

const prepare = (raw: string) => {
  const text = normalizeSearchText(raw)
  const words = text ? text.split(' ') : []
  return {
    text,
    words,
    compact: words.join(''),
    // A number keeps all its digits, so "cs2" finds "Counter-Strike 2" and "gtav" finds
    // "Grand Theft Auto V".
    initials: words.map(word => (/^\p{N}+$/u.test(word) ? word : word[0])).join(''),
  }
}

const matchTier = (target: PreparedText, query: PreparedText) => {
  const { text } = target
  if (!text) return null
  if (text === query.text) return Tier.Exact
  if (text.startsWith(query.text)) return Tier.Prefix
  if (` ${text}`.includes(` ${query.text}`)) return Tier.WordPrefix
  if (text.includes(query.text)) return Tier.Substring
  // Every typed word starts some word in the name, in any order ("oblivion elder scrolls"), or the
  // name squashed together contains the squashed query ("witcher3", "counterstrike").
  if (
    query.words.every(queryWord => target.words.some(word => word.startsWith(queryWord))) ||
    target.compact.includes(query.compact)
  ) {
    return Tier.AllWords
  }
  // Initials only for a single typed word of 2+ characters - one letter would match every title
  // starting with it, which the prefix tiers above already cover.
  if (query.words.length === 1 && query.compact.length >= 2) {
    if (target.initials.startsWith(query.compact)) return Tier.Initials
  }
  return null
}

export interface RankedSearchOptions<T> {
  // The searchable text of an item, best field first. A match in an earlier field outranks one of
  // the same tier in a later field.
  fields: (item: T) => (string | null | undefined)[]
  // An identifier matched only by a query made entirely of digits: an exact match ranks first, a
  // prefix ranks with name prefixes (a Steam AppID).
  numericId?: (item: T) => number
}

export function rankedSearch<T>(items: T[], query: string, options: RankedSearchOptions<T>) {
  const preparedQuery = prepare(query)
  if (!preparedQuery.text) return items

  const digitsQuery = /^\d+$/.test(query.trim()) ? query.trim() : null
  const preparedItems = items.map(item => ({
    item,
    fields: options.fields(item).map(field => prepare(field ?? '')),
  }))

  const fieldCount = Math.max(1, ...preparedItems.map(entry => entry.fields.length))
  const ranked: { item: T; rank: number; index: number }[] = []
  preparedItems.forEach((entry, index) => {
    let best: number | null = null
    if (digitsQuery && options.numericId) {
      const id = String(options.numericId(entry.item))
      if (id === digitsQuery) best = Tier.Exact * fieldCount
      else if (id.startsWith(digitsQuery)) best = Tier.Prefix * fieldCount
    }
    entry.fields.forEach((field, fieldIndex) => {
      const tier = matchTier(field, preparedQuery)
      if (tier === null) return
      const rank = tier * fieldCount + fieldIndex
      if (best === null || rank < best) best = rank
    })
    if (best !== null) ranked.push({ item: entry.item, rank: best, index })
  })

  if (ranked.length > 0) {
    // Explicit index tie-break rather than relying on sort stability, so the caller's own order
    // inside each tier is guaranteed.
    return ranked.sort((a, b) => a.rank - b.rank || a.index - b.index).map(entry => entry.item)
  }

  if (preparedQuery.compact.length < FUZZY_MIN_QUERY_LENGTH) return []
  return new Fuse(preparedItems, {
    keys: ['texts'],
    getFn: entry => entry.fields.map(field => field.text),
    threshold: FUZZY_THRESHOLD,
    ignoreLocation: true,
  })
    .search(preparedQuery.text)
    .map(result => result.item.item)
}
