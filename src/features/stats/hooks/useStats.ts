import type { HistoryDetail, HistoryTotals, Period } from '../types'
import { useCallback, useEffect, useState } from 'react'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { invoke } from '@/shared/utils/invoke'

// The backend counts idle time once a minute
const REFRESH_INTERVAL_MS = 60 * 1000

// Every month's totals for the active account, kept up to date. `null` while loading.
export const useHistoryTotals = () => {
  const account = useSessionStore(state => state.account)
  const [totals, setTotals] = useState<HistoryTotals | null>(null)

  const refresh = useCallback(async () => {
    if (!account) return
    try {
      setTotals(await invoke<HistoryTotals>('get_history_totals', { account }))
    } catch (error) {
      console.error('Error in (get_history_totals):', error)
      // Keeps what's already on screen
      setTotals(previous => previous ?? {})
    }
  }, [account])

  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, REFRESH_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [refresh])

  return { totals, refresh }
}

// The days and top games of a period. Loaded again whenever `totals` is.
export const useHistoryDetail = (
  { year, month }: Period,
  totals: HistoryTotals | null,
  isEnabled: boolean,
) => {
  const account = useSessionStore(state => state.account)
  const [loaded, setLoaded] = useState<{ key: string; detail: HistoryDetail } | null>(null)
  const key = `${year}-${month}`

  useEffect(() => {
    if (!account || !totals || !isEnabled) return
    let isCurrent = true
    invoke<HistoryDetail>('get_history_detail', { account, year, month })
      .then(detail => isCurrent && setLoaded({ key: `${year}-${month}`, detail }))
      .catch(error => console.error('Error in (get_history_detail):', error))
    return () => {
      isCurrent = false
    }
  }, [account, year, month, totals, isEnabled])

  return loaded?.key === key ? loaded.detail : null
}
