import type { GameWithDrops } from '../types'
import { CardFarmingCardChips } from './CardFarmingCardChips'
import { GamePosterAction, GamePosterCard } from '@/shared/components/GamePosterCard'
import { BanIcon, CheckIcon, PlusIcon } from '@/shared/icons'

interface CardFarmingBrowseCardProps {
  game: GameWithDrops
  isWhitelisted: boolean
  isPending: boolean
  isBlacklistPending: boolean
  onToggleWhitelist: () => void
  onBlacklist: () => void
}

// Used in the "Games With Drops" tab - mirrors AchievementUnlockerGameCard, plus a drops-remaining
// count and a blacklist action. A blacklisted game never appears here at all (filtered out server-side
// by `get_games_with_drops` - see `card_farming::blacklist`'s doc comment), so the ban button only
// ever needs to add, never toggle/undo - un-blacklisting happens from the "Blacklisted" tab. The
// whitelist button toggles both ways from here, though - it's a scope list the user can freely add
// to and remove from (see `card_farming::whitelist`'s doc comment).
export const CardFarmingBrowseCard = ({
  game,
  isWhitelisted,
  isPending,
  isBlacklistPending,
  onToggleWhitelist,
  onBlacklist,
}: CardFarmingBrowseCardProps) => {
  return (
    <GamePosterCard
      actions={
        <>
          <GamePosterAction
            aria-label={
              isWhitelisted ? `Remove ${game.name} from whitelist` : `Add ${game.name} to whitelist`
            }
            isPending={isPending}
            onPress={onToggleWhitelist}
          >
            {isWhitelisted ? <CheckIcon fontSize={16} /> : <PlusIcon fontSize={16} />}
          </GamePosterAction>
          <GamePosterAction
            aria-label={`Blacklist ${game.name}`}
            isPending={isBlacklistPending}
            onPress={onBlacklist}
          >
            <BanIcon fontSize={16} />
          </GamePosterAction>
        </>
      }
      appId={game.appId}
      badge={<CardFarmingCardChips appId={game.appId} drops={game} isSelected={isWhitelisted} />}
      isSelected={isWhitelisted}
      name={game.name}
    />
  )
}
