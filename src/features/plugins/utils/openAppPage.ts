import type { NextRouter } from 'next/router'
import { useAchievementManagerStore } from '@/shared/stores/achievementManagerStore'
import { useGamesListStore } from '@/shared/stores/gamesListStore'
import { navigateWithPageTransition } from '@/shared/utils/pageTransition'

// The names are part of the plugin API: add some, never remove one.
const PAGES = new Map<unknown, string>([
  ['games', '/dashboard'],
  ['idling', '/dashboard/idling'],
  ['favorites', '/dashboard/favorites'],
  ['free-games', '/dashboard/free-games'],
  ['card-farming', '/dashboard/card-farming'],
  ['achievement-unlocker', '/dashboard/achievement-unlocker'],
  ['auto-idle', '/dashboard/auto-idle'],
  ['inventory-manager', '/dashboard/inventory-manager'],
  ['leaderboard', '/dashboard/stats'],
])

// Shows one of the app's own pages for a plugin (`sgi.openPage`). Both arguments come from the plugin, so
// nothing but the names above and the account's own games gets through.
export const openAppPage = async (router: NextRouter, page: unknown, appId: unknown) => {
  if (page === 'achievements') {
    const game = useGamesListStore.getState().ownedGames.find(owned => owned.appId === appId)
    if (!game) throw new Error("invalid_argument: the account doesn't have this game")
    useAchievementManagerStore.getState().open(game.appId, game.name ?? '')
    return
  }
  const path = PAGES.get(page)
  if (!path) throw new Error(`invalid_argument: there's no page "${String(page)}"`)
  await navigateWithPageTransition(router, path)
}
