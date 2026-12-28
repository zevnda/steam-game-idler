import type { OwnedGame } from '@/features/games-list/types'
import { useTranslation } from 'react-i18next'
import { GamePosterAction, GamePosterCard } from '@/shared/components/GamePosterCard'
import { CheckIcon, PlusIcon } from '@/shared/icons'

interface FavoriteGameCardProps {
  game: OwnedGame
  isFavorited: boolean
  isPending: boolean
  onToggle: () => void
}

// Used in the "All Games" tab - every owned game with a single toggle action for favorite
// membership.
export const FavoriteGameCard = ({
  game,
  isFavorited,
  isPending,
  onToggle,
}: FavoriteGameCardProps) => {
  const { t } = useTranslation()
  const displayName = game.name ?? t('dashboard.games.unknownName', { appId: game.appId })

  return (
    <GamePosterCard
      showStats
      actions={
        <GamePosterAction
          aria-label={
            isFavorited ? `Remove ${displayName} from favorites` : `Add ${displayName} to favorites`
          }
          isPending={isPending}
          onPress={onToggle}
        >
          {isFavorited ? <CheckIcon fontSize={16} /> : <PlusIcon fontSize={16} />}
        </GamePosterAction>
      }
      appId={game.appId}
      isSelected={isFavorited}
      name={displayName}
    />
  )
}
