import type { HistoryTotals, Period } from '../types'

const pad = (value: number) => String(value).padStart(2, '0')

export const monthKey = (year: number, month: number) => `${year}-${pad(month)}`

export const dayKey = (year: number, month: number, day: number) =>
  `${monthKey(year, month)}-${pad(day)}`

export const currentPeriod = () => {
  const now = new Date()
  return { year: now.getFullYear(), month: now.getMonth() + 1 }
}

export const shiftPeriod = ({ year, month }: Period, by: number) => {
  if (month === null) return { year: year + by, month }
  const date = new Date(year, month - 1 + by, 1)
  return { year: date.getFullYear(), month: date.getMonth() + 1 }
}

// Compares as time does, for periods of the same length
export const periodOrder = ({ year, month }: Period) => year * 12 + (month ?? 0)

export const totalsIn = (totals: HistoryTotals, { year, month }: Period) =>
  month === null
    ? Object.entries(totals)
        .filter(([key]) => key.startsWith(`${year}-`))
        .map(([, counts]) => counts)
    : [totals[monthKey(year, month)] ?? {}]

export const formatPeriod = ({ year, month }: Period, language: string) =>
  month === null
    ? String(year)
    : new Date(year, month - 1, 1).toLocaleDateString(language, { month: 'long', year: 'numeric' })

// SGI only started counting in the last days of 2026, too late for a recap of that year
const FIRST_RECAP_YEAR = 2027

// The year whose recap can be watched right now: this one from 1 December, and still in early January, up
// to and including the 15th. `null` for the rest of the year.
export const recapYear = (now = new Date()) => {
  const isDecember = now.getMonth() === 11
  const isEarlyJanuary = now.getMonth() === 0 && now.getDate() <= 15
  if (!isDecember && !isEarlyJanuary) return null
  const year = isDecember ? now.getFullYear() : now.getFullYear() - 1
  return year >= FIRST_RECAP_YEAR ? year : null
}
