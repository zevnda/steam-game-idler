import type { Board, BoardPeriod } from '../types'
import type { RawBoard, RawEarlierBoard } from '../utils/boards'
import { listen } from '@tauri-apps/api/event'
import { useCallback, useEffect, useState } from 'react'
import { readBoard } from '../utils/boards'
import { invoke } from '@/shared/utils/invoke'

// The server makes the boards again this often
const REFRESH_INTERVAL_MS = 10 * 60 * 1000

export const LEADERBOARD_CHANGED_EVENT = 'leaderboard-changed'

// Dev-only: with this file in `public/` (git-ignored, same shape as RawBoards), the page shows its made-up
// players instead of the real ones.
const DEV_BOARDS_PATH = '/leaderboard.dev.json'

// One that isn't there yet, which is only so on the very first day, is missing
type RawBoards = Partial<
  Record<BoardPeriod, RawBoard> & Record<'month-was' | 'all-was', RawEarlierBoard>
>

export interface Boards {
  current: Record<BoardPeriod, Board | null>
  // Yesterday's, to see who moved. Last month's doesn't move any more.
  earlier: Record<Exclude<BoardPeriod, 'last'>, RawEarlierBoard | null>
}

const getRawBoards = async () => {
  if (process.env.NODE_ENV === 'development') {
    const madeUp = await fetch(DEV_BOARDS_PATH, { cache: 'no-store' })
    if (madeUp.ok) return (await madeUp.json()) as RawBoards
  }
  return invoke<RawBoards>('get_leaderboards')
}

const getBoards = async () => {
  const { month, last, all, 'month-was': monthWas, 'all-was': allWas } = await getRawBoards()
  const boards: Boards = {
    current: {
      month: month ? readBoard(month) : null,
      last: last ? readBoard(last) : null,
      all: all ? readBoard(all) : null,
    },
    earlier: { month: monthWas ?? null, all: allWas ?? null },
  }
  return boards
}

// Every board, loaded together so that switching between them is instant. `boards` is null while
// loading, and `failed` is only set when there's nothing to show instead.
export const useBoards = () => {
  const [boards, setBoards] = useState<Boards | null>(null)
  const [hasFailed, setHasFailed] = useState(false)

  const load = useCallback(async () => {
    try {
      setBoards(await getBoards())
      setHasFailed(false)
    } catch (error) {
      // What's already on screen stays
      console.error('Error in (get_leaderboards):', error)
      setHasFailed(true)
    }
  }, [])

  useEffect(() => {
    load()
    const timer = setInterval(() => {
      // People leave this page open, and the server can only answer so often in a day
      if (document.visibilityState === 'visible') load()
    }, REFRESH_INTERVAL_MS)
    // Somebody who has just left shouldn't still see themselves
    const unlisten = listen(LEADERBOARD_CHANGED_EVENT, load)
    return () => {
      clearInterval(timer)
      unlisten.then(stop => stop())
    }
  }, [load])

  return { boards, failed: !boards && hasFailed, retry: load }
}
