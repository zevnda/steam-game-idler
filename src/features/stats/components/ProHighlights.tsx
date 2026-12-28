import type { TranslationKey } from '@/i18n'
import type { IconType } from 'react-icons'
import type { HistoryCounts } from '../types'
import { useTranslation } from 'react-i18next'
import { TbBox, TbCards, TbCurrencyDollar, TbGift, TbRefresh, TbTrophy } from 'react-icons/tb'
import { UpgradeButton } from './UpgradeButton'
import { cn } from '@heroui/react'
import { TierBadge } from '@/shared/components/TierBadge'

const PRO_FEATURES: {
  count: keyof HistoryCounts
  feature: TranslationKey
  what: TranslationKey
  Icon: IconType
}[] = [
  {
    count: 'autoFreeGames',
    feature: 'proMode.cards.freeGames.title',
    what: 'dashboard.sidebar.nav.freeGames',
    Icon: TbGift,
  },
  {
    count: 'autoCards',
    feature: 'proMode.cards.autoFarmCards.title',
    what: 'dashboard.inventoryManager.filter.cards',
    Icon: TbCards,
  },
  {
    count: 'gamesRotated',
    feature: 'dashboard.autoIdle.settings.rotation.title',
    what: 'dashboard.sidebar.nav.games',
    Icon: TbRefresh,
  },
  {
    count: 'autoAchievements',
    feature: 'dashboard.achievementUnlocker.settings.perfectGames.title',
    what: 'dashboard.achievements.tabs.achievements',
    Icon: TbTrophy,
  },
  {
    count: 'dupesListed',
    feature: 'proMode.cards.sellDupes.title',
    what: 'dashboard.stats.itemsListed',
    Icon: TbCurrencyDollar,
  },
  {
    count: 'autoBoosters',
    feature: 'dashboard.inventoryManager.boosters.daily',
    what: 'dashboard.inventoryManager.filter.boosters',
    Icon: TbBox,
  },
]

interface ProHighlightsProps {
  total: HistoryCounts
  isLocked: boolean
}

// Only what PRO features did by themselves, see the `auto` counts in the backend. Without Gamer it's
// what they could be doing.
export const ProHighlights = ({ total, isLocked }: ProHighlightsProps) => {
  const { t, i18n } = useTranslation()
  return (
    <section className='stats-pro flex min-w-0 flex-1 flex-col gap-4 rounded-3xl p-5 text-white'>
      <h3 className='flex items-center gap-2 text-base font-extrabold'>
        {t(isLocked ? 'dashboard.sidebar.goPro.title' : 'dashboard.stats.proTitle')}
        <TierBadge tier='gamer' />
      </h3>
      <ul className='flex flex-1 flex-col justify-between gap-2.5'>
        {PRO_FEATURES.map(({ count, feature, what, Icon }) => {
          const value = total[count] ?? 0
          return (
            <li
              key={count}
              className={cn(
                'flex min-h-15 items-center gap-3 rounded-2xl bg-white/8 px-3.5 py-2',
                value === 0 && !isLocked && 'opacity-55',
              )}
            >
              <span className='flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/15'>
                <Icon fontSize={19} />
              </span>
              <span className='min-w-0 flex-1 text-sm font-semibold'>{t(feature)}</span>
              {!isLocked && (
                <span className='flex flex-col items-end'>
                  <span className='text-2xl leading-tight font-black tabular-nums'>
                    {value.toLocaleString(i18n.language)}
                  </span>
                  <span className='text-xs text-white/75'>{t(what)}</span>
                </span>
              )}
            </li>
          )
        })}
      </ul>
      {isLocked && (
        <div className='flex justify-center'>
          <UpgradeButton />
        </div>
      )}
    </section>
  )
}
