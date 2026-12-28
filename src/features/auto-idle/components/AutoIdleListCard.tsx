import type { AutoIdleEntry } from '../types'
import { useTranslation } from 'react-i18next'
import { TbPin, TbPinnedFilled, TbX } from 'react-icons/tb'
import { Switch } from '@heroui/react'
import { AppTooltip } from '@/shared/components/AppTooltip'
import { GamePosterAction, GamePosterCard } from '@/shared/components/GamePosterCard'

interface AutoIdleListCardProps {
  game: AutoIdleEntry
  isPending: boolean
  isRotating: boolean
  onToggleEnabled: () => void
  onTogglePinned: () => void
  onRemove: () => void
}

// Used in the "Queue" tab - an enable/disable switch and a remove button (the whole card is draggable to reorder - see SortableAutoIdleListCard, which wraps this). The one
// real difference from FavoriteListCard/AchievementUnlockerListCard: this queue's entries carry
// their own `enabled` flag (dimmed when off, matching `main`'s `GameCard`'s `opacity-50`
// treatment for a disabled auto-idle entry), so a game can stay queued without actually being
// started on next launch/"Start Now".
export const AutoIdleListCard = ({
  game,
  isPending,
  isRotating,
  onToggleEnabled,
  onTogglePinned,
  onRemove,
}: AutoIdleListCardProps) => {
  const { t } = useTranslation()

  return (
    <GamePosterCard
      showStats
      actions={
        <>
          <Switch
            aria-label={`Toggle auto-idle for ${game.name}`}
            isDisabled={isPending}
            isSelected={game.enabled}
            onChange={onToggleEnabled}
          >
            <Switch.Content>
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch.Content>
          </Switch>
          <div className='ml-auto flex gap-1.5'>
            {isRotating && (
              <AppTooltip.Root>
                <AppTooltip.Trigger>
                  <GamePosterAction
                    aria-label={`${game.pinned ? 'Unpin' : 'Pin'} ${game.name}`}
                    aria-pressed={game.pinned ?? false}
                    isPending={isPending}
                    onPress={onTogglePinned}
                  >
                    {game.pinned ? <TbPinnedFilled fontSize={16} /> : <TbPin fontSize={16} />}
                  </GamePosterAction>
                </AppTooltip.Trigger>
                <AppTooltip.Content>{t('dashboard.autoIdle.neverRotateOut')}</AppTooltip.Content>
              </AppTooltip.Root>
            )}
            <GamePosterAction
              aria-label={`Remove ${game.name}`}
              isPending={isPending}
              onPress={onRemove}
            >
              <TbX fontSize={16} />
            </GamePosterAction>
          </div>
        </>
      }
      appId={game.appId}
      isDimmed={!game.enabled}
      name={game.name}
    />
  )
}
