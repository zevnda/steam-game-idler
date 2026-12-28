import type { AchievementUnlockerEntry } from '../types'
import { GamePosterAction, GamePosterCard } from '@/shared/components/GamePosterCard'
import { SortIcon, XIcon } from '@/shared/icons'

interface AchievementUnlockerListCardProps {
  game: AchievementUnlockerEntry
  isPending?: boolean
  onRemove: () => void
  onEditOrder: () => void
}

// Used in the "Queue" tab - an "edit order" button (opens the per-game
// achievement-order overlay) and a remove button. The whole card is draggable to reorder - see
// SortableAchievementUnlockerListCard, which wraps this, mirroring
// favorites/SortableFavoriteListCard's shape exactly.
export const AchievementUnlockerListCard = ({
  game,
  isPending,
  onRemove,
  onEditOrder,
}: AchievementUnlockerListCardProps) => {
  return (
    <GamePosterCard
      showStats
      actions={
        <>
          <GamePosterAction aria-label={`Edit unlock order for ${game.name}`} onPress={onEditOrder}>
            <SortIcon fontSize={16} />
          </GamePosterAction>
          <GamePosterAction
            aria-label={`Remove ${game.name}`}
            isPending={isPending}
            onPress={onRemove}
          >
            <XIcon fontSize={16} />
          </GamePosterAction>
        </>
      }
      appId={game.appId}
      name={game.name}
    />
  )
}
