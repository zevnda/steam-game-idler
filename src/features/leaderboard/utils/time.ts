import type { Board, BoardPeriod } from '../types'

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

// "in 2 days", then "in 5 hours", then "in 12 minutes", in the user's language
export const timeUntil = (endsAt: number, now: number, language: string) => {
  const left = Math.max(0, endsAt - now)
  const format = new Intl.RelativeTimeFormat(language)
  if (left >= 2 * DAY) return format.format(Math.floor(left / DAY), 'day')
  if (left >= 2 * HOUR) return format.format(Math.floor(left / HOUR), 'hour')
  return format.format(Math.max(1, Math.ceil(left / MINUTE)), 'minute')
}

// "this month" and "last month" in the user's language, from the system
export const monthName = (period: Exclude<BoardPeriod, 'all'>, language: string) =>
  new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(
    period === 'month' ? 0 : -1,
    'month',
  )

// "14:32", or "2:32 PM", on the user's own clock
export const formatMadeAt = ({ madeAt }: Board, language: string) =>
  new Date(madeAt).toLocaleTimeString(language, { timeStyle: 'short' })

// "December 2026". The board's months are UTC.
export const formatBoardMonth = ({ period }: Board, language: string) =>
  new Date(`${period}-01T00:00:00Z`).toLocaleDateString(language, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
