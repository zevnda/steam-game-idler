import type { CardFarmingBlacklistEntry, GameWithDrops } from '../types'
import { CardFarmingCardChips } from './CardFarmingCardChips'
import { GamePosterAction, GamePosterCard } from '@/shared/components/GamePosterCard'
import { XIcon } from '@/shared/icons'

interface CardFarmingBlacklistCardProps {
  game: CardFarmingBlacklistEntry
  drops: GameWithDrops | undefined
  isPending: boolean
  onRemove: () => void
}

// Used in the "Blacklisted" tab - mirrors CardFarmingWhitelistCard's single remove action -
// neither list has any ordering concept, only membership.
export const CardFarmingBlacklistCard = ({
  game,
  drops,
  isPending,
  onRemove,
}: CardFarmingBlacklistCardProps) => {
  return (
    <GamePosterCard
      actions={
        <GamePosterAction
          aria-label={`Remove ${game.name} from blacklist`}
          isPending={isPending}
          onPress={onRemove}
        >
          <XIcon fontSize={16} />
        </GamePosterAction>
      }
      appId={game.appId}
      badge={<CardFarmingCardChips appId={game.appId} drops={drops} />}
      name={game.name}
    />
  )
}
