import type { GameWithDrops } from '../types'
import { CardFarmingBrowseCard } from './CardFarmingBrowseCard'
import { AdCard } from '@/shared/components/pro/AdCard'
import { useShowsAds } from '@/shared/hooks/useShowsAds'
import { useGameCardStyleStore } from '@/shared/stores/gameCardStyleStore'
import { isAdTall } from '@/shared/utils/gridAd'

interface CardFarmingBrowseGridProps {
  games: GameWithDrops[]
  whitelistedAppIds: Set<number>
  pendingAppIds: Set<number>
  pendingBlacklistAppIds: Set<number>
  onToggleWhitelist: (game: GameWithDrops) => void
  onBlacklist: (game: GameWithDrops) => void
}

// Plain CSS grid, not `VirtualizedGameGrid` (which is hard-typed to `OwnedGame[]`) - "games with
// drops remaining" is inherently a bounded subset of the owned-games library, consistent with this
// repo's existing "skip virtualizing genuinely bounded lists" convention (see
// AchievementUnlockerListGrid's identical choice for the same reason).
export const CardFarmingBrowseGrid = ({
  games,
  whitelistedAppIds,
  pendingAppIds,
  pendingBlacklistAppIds,
  onToggleWhitelist,
  onBlacklist,
}: CardFarmingBrowseGridProps) => {
  const showsAds = useShowsAds()
  const isTall = isAdTall(useGameCardStyleStore(state => state.style))
  return (
    <div className='game-grid page-content'>
      {/* The height is only for when there's no game beside it to give the row one. */}
      {showsAds && <AdCard className={isTall ? 'row-span-2 min-h-56' : 'col-span-2 min-h-56'} />}
      {games.map(game => (
        <CardFarmingBrowseCard
          key={game.appId}
          game={game}
          isBlacklistPending={pendingBlacklistAppIds.has(game.appId)}
          isPending={pendingAppIds.has(game.appId)}
          isWhitelisted={whitelistedAppIds.has(game.appId)}
          onBlacklist={() => onBlacklist(game)}
          onToggleWhitelist={() => onToggleWhitelist(game)}
        />
      ))}
    </div>
  )
}
