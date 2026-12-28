import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LeaderboardView } from './LeaderboardView'
import { Tab, TabIndicator, TabList, TabListContainer, TabsRoot } from '@heroui/react'
import { useRouter } from 'next/router'
import { StatsPage } from '@/features/stats/components/StatsPage'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { switchViewWithTransition } from '@/shared/utils/pageTransition'

type View = 'leaderboard' | 'stats'

// The leaderboard, with the account's own statistics as its second tab. It always opens on the
// leaderboard, also for somebody who didn't join.
export const LeaderboardPage = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const account = useSessionStore(state => state.account)
  const [view, setView] = useState<View>('leaderboard')

  useEffect(() => {
    if (!account) router.replace('/')
  }, [account, router])

  if (!account) return null

  const tabs = (
    <TabsRoot
      selectedKey={view}
      onSelectionChange={key => switchViewWithTransition('tabs', () => setView(key as View))}
    >
      <TabListContainer>
        <TabList aria-label='View'>
          <Tab className='whitespace-nowrap' id='leaderboard'>
            {t('dashboard.leaderboard.title')}
            <TabIndicator />
          </Tab>
          <Tab className='whitespace-nowrap' id='stats'>
            {t('dashboard.leaderboard.myStats')}
            <TabIndicator />
          </Tab>
        </TabList>
      </TabListContainer>
    </TabsRoot>
  )
  return (
    <div className='tabs-transition-area h-full'>
      {view === 'leaderboard' ? <LeaderboardView tabs={tabs} /> : <StatsPage tabs={tabs} />}
    </div>
  )
}
