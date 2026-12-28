import { useEffect } from 'react'
import { useHistoryTotals } from '../hooks/useStats'
import { recapYear } from '../utils/periods'
import { RecapModal } from './RecapModal'
import { useRecapStore } from '@/shared/stores/recapStore'

// Decides whether there's a recap to watch, and shows it from wherever it's opened. Mounted once in
// DashboardShell. Asks for the totals again every minute (useHistoryTotals), which is also how an app
// that's left running notices that the time of year has come.
export const RecapHost = () => {
  const { totals } = useHistoryTotals()
  const isOpen = useRecapStore(state => state.isOpen)
  const close = useRecapStore(state => state.close)
  const setYear = useRecapStore(state => state.setYear)
  const thisYear = recapYear()
  const year =
    thisYear !== null && Object.keys(totals ?? {}).some(key => key.startsWith(`${thisYear}-`))
      ? thisYear
      : null

  useEffect(() => setYear(year), [year, setYear])

  if (!totals || year === null) return null
  return <RecapModal isOpen={isOpen} totals={totals} year={year} onOpenChange={close} />
}
