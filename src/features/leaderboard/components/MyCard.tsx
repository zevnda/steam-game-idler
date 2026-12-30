import type { RankedPlayer } from '../types'
import { useTranslation } from 'react-i18next'
import { Moved, PlayerName, PlayerPicture, Streak, tierRing } from './PlayerParts'
import { Button } from '@heroui/react'
import { TierBadge } from '@/shared/components/TierBadge'
import { useAddAccountModalStore } from '@/shared/stores/addAccountModalStore'

interface MyCardProps {
  // Null while they have nothing on this board
  me: RankedPlayer | null
  // Without it, they're here with Local Sign-in, which can't join
  hasJoined: boolean
  // How much more it takes to move up, null for first place
  next: { place: number; amount: number } | null
  // Last month can't be changed any more
  isOver: boolean
  format: (value: number) => string
}

// The user's own place. Beside the list, so it stays in view without covering anything.
export const MyCard = ({ me, hasJoined, next, isOver, format }: MyCardProps) => {
  const { t } = useTranslation()
  const openAddAccount = useAddAccountModalStore(state => state.open)

  return (
    <section className='leaderboard-me order-first w-full rounded-3xl p-4 @4xl:order-none'>
      {me ? (
        <>
          <div className='flex items-center gap-3'>
            <PlayerPicture className={tierRing(me)} player={me} size={44} />
            <span className='flex min-w-0 flex-1 flex-col'>
              <PlayerName className='text-sm' player={me} />
              <span className='flex items-center gap-1.5'>
                {me.tier && <TierBadge tier={me.tier} />}
                <Streak days={me.streakNow} />
              </span>
            </span>
            <span className='flex shrink-0 flex-col items-end'>
              <span className='text-2xl leading-none font-black tabular-nums'>{`#${me.place}`}</span>
              {!!me.moved && <Moved by={me.moved} />}
            </span>
          </div>
          <div className='mt-3 flex items-baseline justify-between gap-3 text-xs text-foreground/75'>
            <span className='min-w-0'>
              {!isOver &&
                (next
                  ? t('dashboard.leaderboard.next', {
                      amount: format(next.amount),
                      place: next.place,
                    })
                  : t('dashboard.leaderboard.first'))}
            </span>
            <span className='shrink-0 text-base font-extrabold text-foreground tabular-nums'>
              {format(me.value)}
            </span>
          </div>
        </>
      ) : (
        <div className='flex flex-col items-start gap-3'>
          <p className='text-sm font-semibold'>
            {t(hasJoined ? 'dashboard.leaderboard.nothingYet' : 'dashboard.leaderboard.agentOnly')}
          </p>
          {!hasJoined && (
            <Button size='sm' onPress={openAddAccount}>
              {t('auth.landing.agentButton')}
            </Button>
          )}
        </div>
      )}
    </section>
  )
}
