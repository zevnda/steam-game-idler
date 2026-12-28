import type { HistoryCounts, HistoryDetail, HistoryTotals, Metric } from '../types'
import type { SummaryContent } from './drawSummary'
import { addCounts, formatMetric, METRICS } from '../utils/metrics'
import { totalsIn } from '../utils/periods'
import { dailyFacts, MIN_IDLE_SECS } from './recapData'

const TOP_GAMES = 5

// Not translated, like the rest of the story, see RecapCard.
const LABELS: Record<Metric, string> = {
  idleSecs: 'Hours idled',
  cards: 'Trading cards',
  achievements: 'Achievements',
  freeGames: 'Free games',
  badges: 'Badges',
  itemsListed: 'Items listed',
}

const idled = (counts: HistoryCounts) => counts.idleSecs ?? 0

// The story's last card about the year. `detail` is only there with Gamer.
export const summaryContent = (
  year: number,
  totals: HistoryTotals,
  detail: HistoryDetail | null,
  nameOf: (appId: number) => string,
) => {
  const language = 'en-US'
  const total = addCounts(totalsIn(totals, { year, month: null }))
  const [hero, ...stats] = METRICS.map(({ id }) => ({
    amount: total[id] ?? 0,
    value: formatMetric(id, total[id] ?? 0, language),
    label: LABELS[id],
  }))

  const months = Object.entries(totals).filter(([key]) => key.startsWith(`${year}-`))
  const [busiestMonth] = months.reduce((best, month) =>
    idled(month[1]) > idled(best[1]) ? month : best,
  )
  const daily = dailyFacts(total, detail)
  const highlights = [
    daily && {
      value: daily.bestDay.date.toLocaleDateString(language, { day: 'numeric', month: 'short' }),
      label: 'Best day',
    },
    {
      // In the middle of the month, so that it's the same one in every time zone
      value: new Date(`${busiestMonth}-15T12:00`).toLocaleDateString(language, { month: 'long' }),
      label: 'Busiest month',
    },
    daily
      ? { value: daily.activeDays.toLocaleString(language), label: 'Active days' }
      : {
          value: String(months.length),
          label: months.length === 1 ? 'Active month' : 'Active months',
        },
  ].filter(highlight => highlight !== null)

  const games = (detail?.games ?? [])
    .filter(game => idled(game.counts) >= MIN_IDLE_SECS)
    .sort((a, b) => idled(b.counts) - idled(a.counts))
    .slice(0, TOP_GAMES)
    .map(({ appId, counts }) => ({
      appId,
      name: nameOf(appId),
      value: `${formatMetric('idleSecs', idled(counts), language)} hr`,
    }))

  return {
    title: `${year} recap`,
    hero,
    stats: stats.filter(({ amount }) => amount > 0),
    highlights,
    topGames: games.length > 0 ? { title: 'Top games', games } : null,
  } satisfies SummaryContent
}
