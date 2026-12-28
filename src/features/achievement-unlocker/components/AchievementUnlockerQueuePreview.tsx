import { useTranslation } from 'react-i18next'
import { Button } from '@heroui/react'
import { PageBannerPreview } from '@/shared/components/dashboard/PageBanner'
import { GamePosterAction, GamePosterCard } from '@/shared/components/GamePosterCard'
import { PlayIcon, SortIcon, XIcon } from '@/shared/icons'
import { PREVIEW_GAMES } from '@/shared/utils/previewGameArt'

const CARDS = [PREVIEW_GAMES.baldursGate3, PREVIEW_GAMES.eldenRing, PREVIEW_GAMES.wukong]
const REVEALED_CARD_INDEX = 1

// The Queue tab with games on it, for its empty-state banner.
export const AchievementUnlockerQueuePreview = () => {
  const { t } = useTranslation()

  return (
    <PageBannerPreview
      action={
        <Button size='sm' variant='primary'>
          <PlayIcon fontSize={14} />
          {t('common.actions.start')}
        </Button>
      }
      count={CARDS.length}
      title={t('common.tabs.queue')}
    >
      {CARDS.map((game, index) => (
        <GamePosterCard
          forceCover
          key={game.appId}
          {...game}
          actions={
            <>
              <GamePosterAction aria-label={t('common.actions.settings')}>
                <SortIcon fontSize={16} />
              </GamePosterAction>
              <GamePosterAction aria-label={t('common.actions.clear')}>
                <XIcon fontSize={16} />
              </GamePosterAction>
            </>
          }
          hasContextMenu={false}
          isAlwaysRevealed={index === REVEALED_CARD_INDEX}
        />
      ))}
    </PageBannerPreview>
  )
}
