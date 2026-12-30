import { useTranslation } from 'react-i18next'
import { Button } from '@heroui/react'
import { TrophyIcon } from '@/shared/icons'

// Invites the user to join, at the bottom of the page where it's hard to miss. Gone once they have:
// their own place is in MyCard.
export const JoinBar = ({ onJoin }: { onJoin: () => void }) => {
  const { t } = useTranslation()

  return (
    <div className='pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-background via-background/90 to-transparent px-6 pt-8 pr-[calc(1.5rem+var(--scrollbar-size))] pb-4'>
      <div className='leaderboard-me pointer-events-auto flex min-h-16 items-center gap-4 rounded-2xl px-4 py-2.5'>
        <span className='stats-chip flex size-11 shrink-0 items-center justify-center rounded-xl text-white'>
          <TrophyIcon fontSize={22} />
        </span>
        <span className='min-w-0 flex-1 text-sm font-semibold'>
          {t('dashboard.leaderboard.settingText')}
        </span>
        <Button onPress={onJoin}>{t('dashboard.leaderboard.join')}</Button>
      </div>
    </div>
  )
}
