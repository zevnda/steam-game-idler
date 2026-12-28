import type { CraftableBadge } from '../../types'
import { useTranslation } from 'react-i18next'
import { XP_PER_BADGE_LEVEL } from '../../hooks/useBadgeCrafting'
import { GamePosterAction, GamePosterCard } from '@/shared/components/GamePosterCard'
import { GameChip } from '@/shared/components/GameStatChips'
import { BadgeIcon, HammerIcon, SparklesIcon } from '@/shared/icons'

interface BadgeCraftCardProps {
  badge: CraftableBadge
  isDisabled: boolean
  onCraft: () => void
}

// One craftable badge in the Badges tab, on the same card every game grid uses. The level it's at
// and the foil marker sit in the top corners like other pages' stat chips; the line under the name
// says what crafting would give. The craft button is always showing - crafting is the whole point of
// this tab, so it shouldn't need a hover to find.
export const BadgeCraftCard = ({ badge, isDisabled, onCraft }: BadgeCraftCardProps) => {
  const { t } = useTranslation()
  const name = badge.appName || String(badge.appId)

  return (
    <GamePosterCard
      isAlwaysRevealed
      actions={
        <GamePosterAction
          aria-label={t('dashboard.inventoryManager.badges.craft')}
          isDisabled={isDisabled}
          onPress={onCraft}
        >
          <HammerIcon fontSize={16} />
        </GamePosterAction>
      }
      appId={badge.appId}
      badge={
        <>
          <GameChip
            corner='left'
            label={t('dashboard.inventoryManager.badgeLevel', { level: badge.currentLevel })}
          >
            <BadgeIcon aria-hidden fontSize={11} />
            {badge.currentLevel}
          </GameChip>
          {badge.foil && (
            <GameChip corner='right' label={t('dashboard.inventoryManager.filter.foil')}>
              <SparklesIcon aria-hidden fontSize={11} />
              {t('dashboard.inventoryManager.filter.foil')}
            </GameChip>
          )}
        </>
      }
      // A badge can come from cards for a game that isn't in the library (traded or bought cards),
      // which the game context menu assumes it is.
      hasContextMenu={false}
      meta={t('dashboard.inventoryManager.badges.readyLevels', {
        count: badge.craftableLevels,
        xp: badge.craftableLevels * XP_PER_BADGE_LEVEL,
      })}
      name={name}
    />
  )
}
