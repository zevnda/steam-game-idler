import type { OwnedGame } from '@/features/games-list/types'
import { useTranslation } from 'react-i18next'
import { GamePosterAction, GamePosterCard } from '@/shared/components/GamePosterCard'
import { CheckIcon, PlusIcon } from '@/shared/icons'

interface AutoIdleGameCardProps {
  game: OwnedGame
  isQueued: boolean
  isPending: boolean
  onToggle: () => void
}

// Used in the "All Games" tab - mirrors FavoriteGameCard/AchievementUnlockerGameCard's single
// toggle action, for membership of this auto-idle queue.
export const AutoIdleGameCard = ({
  game,
  isQueued,
  isPending,
  onToggle,
}: AutoIdleGameCardProps) => {
  const { t } = useTranslation()
  const displayName = game.name ?? t('dashboard.games.unknownName', { appId: game.appId })

  return (
    <GamePosterCard
      showStats
      actions={
        <GamePosterAction
          aria-label={isQueued ? `Remove ${displayName}` : `Add ${displayName}`}
          isPending={isPending}
          onPress={onToggle}
        >
          {isQueued ? <CheckIcon fontSize={16} /> : <PlusIcon fontSize={16} />}
        </GamePosterAction>
      }
      appId={game.appId}
      isSelected={isQueued}
      name={displayName}
    />
  )
}
