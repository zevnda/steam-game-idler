import type { HistoryCounts, HistoryDetail, HistoryTotals, Metric } from '../types'
import { addCounts } from '../utils/metrics'
import { monthKey, totalsIn } from '../utils/periods'
import { fetchGameArt } from '@/shared/stores/gameArtStore'

export interface RecapGame {
  appId: number
  name: string
  counts: HistoryCounts
}

// Without Gamer, SGI only keeps each month's totals, so everything about days and games is missing.
export interface RecapData {
  year: number
  // Adds the card about what Gamer would have shown
  isFree: boolean
  total: HistoryCounts
  // January first
  monthSecs: number[]
  // `null` as well if the plan started later in the year: the days before it aren't known, so counting
  // the rest would be wrong.
  daily: DailyFacts | null
  gameCount: number | null
  // Empty if it isn't known
  top: Record<'idleSecs' | 'cards' | 'achievements', RecapGame[]>
  // January first, `null` for a month nothing idled in
  monthGames: (RecapGame | null)[]
  // By app id, without the ones that couldn't be loaded
  headers: Map<number, HTMLImageElement>
  poster: HTMLImageElement | null
  // The whole year on one card, which ends the story
  summary: HTMLCanvasElement
}

export interface DailyFacts {
  // Keyed `2026-12-31`
  days: Record<string, HistoryCounts>
  activeDays: number
  streak: { days: number; from: Date; to: Date }
  bestDay: { date: Date; idleSecs: number }
}

const DAY_MS = 24 * 60 * 60 * 1000
const TOP_GAMES = 5

// A tenth of an hour. Anything less would be shown as 0 hours.
export const MIN_IDLE_SECS = 360

// Noon, so that it's the same day in every time zone
const dateOf = (key: string) => new Date(`${key}T12:00`)

const idled = (counts: HistoryCounts) => counts.idleSecs ?? 0

const longestStreak = (keys: string[]) => {
  let best = { from: 0, to: 0 }
  let from = 0
  for (let i = 1; i < keys.length; i++) {
    const gap = Math.round((dateOf(keys[i]).getTime() - dateOf(keys[i - 1]).getTime()) / DAY_MS)
    if (gap > 1) from = i
    if (i - from > best.to - best.from) best = { from, to: i }
  }
  return {
    days: best.to - best.from + 1,
    from: dateOf(keys[best.from]),
    to: dateOf(keys[best.to]),
  }
}

// Asked for in a way that lets a canvas it's drawn on still be saved. The query keeps it apart from a copy
// the page has already cached without that permission.
export const loadImage = (url: string) =>
  new Promise<HTMLImageElement | null>(resolve => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = `${url}${url.includes('?') ? '&' : '?'}recap`
  })

const CDN = 'https://cdn.cloudflare.steamstatic.com/steam/apps'

export const loadHeader = (appId: number) => loadImage(`${CDN}/${appId}/header.jpg`)

const loadPoster = async (appId: number) => {
  const { portrait } = (await fetchGameArt([appId]))[appId]
  const poster = portrait && (await loadImage(portrait))
  return poster || (await loadImage(`${CDN}/${appId}/library_600x900.jpg`))
}

// How much of the year's idle time the days have to add up to before they're called the whole year
const COMPLETE = 0.9

export const dailyFacts = (total: HistoryCounts, detail: HistoryDetail | null) => {
  const days = detail?.days ?? {}
  const active = Object.keys(days).sort()
  const known = active.reduce((sum, key) => sum + idled(days[key]), 0)
  if (known === 0 || known < idled(total) * COMPLETE) return null
  const bestDay = active.reduce((best, key) => (idled(days[key]) > idled(days[best]) ? key : best))
  return {
    days,
    activeDays: active.length,
    streak: longestStreak(active),
    bestDay: { date: dateOf(bestDay), idleSecs: idled(days[bestDay]) },
  } satisfies DailyFacts
}

interface RecapSource {
  year: number
  isFree: boolean
  totals: HistoryTotals
  detail: HistoryDetail | null
  nameOf: (appId: number) => string
  summary: HTMLCanvasElement
}

export const loadRecapData = async ({
  year,
  isFree,
  totals,
  detail,
  nameOf,
  summary,
}: RecapSource) => {
  const named = ({ appId, counts }: HistoryDetail['games'][number]) => ({
    appId,
    counts,
    name: nameOf(appId),
  })
  const topBy = (metric: Metric) =>
    (detail?.games ?? [])
      .filter(game => (game.counts[metric] ?? 0) >= (metric === 'idleSecs' ? MIN_IDLE_SECS : 1))
      .sort((a, b) => (b.counts[metric] ?? 0) - (a.counts[metric] ?? 0))
      .slice(0, TOP_GAMES)
      .map(named)
  const top = {
    idleSecs: topBy('idleSecs'),
    cards: topBy('cards'),
    achievements: topBy('achievements'),
  }

  const appIds = [...new Set(Object.values(top).flatMap(games => games.map(game => game.appId)))]
  const favorite = top.idleSecs.at(0)
  const [poster, ...headers] = await Promise.all([
    favorite ? loadPoster(favorite.appId) : null,
    ...appIds.map(loadHeader),
  ])

  const keys = Array.from({ length: 12 }, (_, index) => monthKey(year, index + 1))
  const total = addCounts(totalsIn(totals, { year, month: null }))
  return {
    year,
    isFree,
    total,
    monthSecs: keys.map(key => idled(totals[key] ?? {})),
    daily: dailyFacts(total, detail),
    gameCount: detail?.gameCount || null,
    top,
    monthGames: keys.map(key => {
      const game = detail?.monthGames[key]
      return game && idled(game.counts) >= MIN_IDLE_SECS ? named(game) : null
    }),
    headers: new Map(
      appIds.flatMap((appId, index) => {
        const image = headers[index]
        return image ? [[appId, image] as const] : []
      }),
    ),
    poster,
    summary,
  } satisfies RecapData
}
