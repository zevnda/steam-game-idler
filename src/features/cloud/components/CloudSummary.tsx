import type { ReactNode } from 'react'
import type { CloudAccount } from '../types'
import { formatCloudMoment } from '../utils'
import { Button, cn } from '@heroui/react'
import { useRouter } from 'next/router'
import { CheckIcon, GamesIcon, GridIcon, IdlingIcon, UserIcon } from '@/shared/icons'
import { useAccountsOverviewStore } from '@/shared/stores/accountsOverviewStore'
import { useAchievementUnlockerStore } from '@/shared/stores/achievementUnlockerStore'
import { useCardFarmingStore } from '@/shared/stores/cardFarmingStore'
import { useIdlingStore } from '@/shared/stores/idlingStore'
import { navigateWithPageTransition } from '@/shared/utils/pageTransition'

const countGames = (games: number) => `${games} ${games === 1 ? 'game' : 'games'}`

const joinNames = (names: string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]

// What it's doing in one sentence. The Idling page and the overview have the details.
const describeWork = (games: number, features: string[]) => {
  const idling = games > 0 ? `${countGames(games)} idling.` : ''
  if (features.length === 0) return idling
  return `${idling} ${joinNames(features)} ${features.length > 1 ? 'are' : 'is'} on.`.trim()
}

// The same while the user plays. SGI keeps its list then, but none of it runs.
const describeWaiting = (games: number, features: string[]) => {
  const names = games > 0 ? [countGames(games), ...features] : features
  return `${joinNames(names)} ${names.length > 1 || games > 1 ? 'are' : 'is'} waiting.`
}

const useWork = (isPaused = false) => {
  const appIds = useIdlingStore(state => state.appIds)
  const claims = useIdlingStore(state => state.claimsByOwner)
  const isFarming = useCardFarmingStore(state => state.state.isFarming)
  const isUnlocking = useAchievementUnlockerStore(state => state.state.isRunning)
  const features = [
    isFarming && 'Card Farming',
    isUnlocking && 'Achievement Unlocker',
    (claims.auto_idle?.length ?? 0) > 0 && 'Automatic Idler',
  ].filter(name => typeof name === 'string')
  return {
    isBusy: appIds.length > 0 || features.length > 0,
    text: (isPaused ? describeWaiting : describeWork)(appIds.length, features),
  }
}

const Stat = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className='min-w-40 flex-1 bg-surface p-5'>
    <p className='text-sm text-muted'>{label}</p>
    <p className='mt-1 flex items-center gap-2 text-lg font-bold tabular-nums'>{children}</p>
  </div>
)

interface CloudSummaryProps {
  cloudAccount: CloudAccount
  isOnline: boolean
  // While the user plays a game themselves
  isPaused: boolean
}

export const CloudSummary = ({ cloudAccount, isOnline, isPaused }: CloudSummaryProps) => {
  const { runningSince, uptime } = cloudAccount
  const openOverview = useAccountsOverviewStore(state => state.setOpen)
  const { isBusy, text } = useWork(isPaused)

  return (
    <>
      {isBusy && (
        <section className='flex shrink-0 items-center gap-4 rounded-2xl bg-surface p-5'>
          <span className='flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface-secondary'>
            <IdlingIcon fontSize={22} />
          </span>
          <div className='min-w-0 flex-1'>
            <h2 className='text-base font-bold'>{isPaused ? 'Paused' : 'Running now'}</h2>
            <p className='text-sm text-muted'>{text}</p>
          </div>
          <Button variant='secondary' onPress={() => openOverview(true)}>
            <GridIcon fontSize={17} />
            Overview
          </Button>
        </section>
      )}
      <section className='flex shrink-0 flex-wrap gap-px overflow-hidden rounded-2xl bg-separator'>
        <Stat label='Connection'>
          <span className={cn('size-2.5 rounded-full', isOnline ? 'bg-success' : 'bg-warning')} />
          {isOnline ? 'Connected' : 'Reconnecting...'}
        </Stat>
        <Stat label='Running since'>
          {runningSince ? formatCloudMoment(runningSince) : 'Just now'}
        </Stat>
        <Stat label='Online, last 7 days'>
          {uptime === null ? 'Not enough data' : `${uptime}%`}
        </Stat>
      </section>
    </>
  )
}

const STEPS = [
  { icon: UserIcon, title: 'Add your account', text: 'Cloud gets its own Steam sign-in.' },
  { icon: GamesIcon, title: 'Start a game', text: 'Or Card Farming, or the Achievement Unlocker.' },
  { icon: IdlingIcon, title: 'Turn your PC off', text: 'Everything keeps running.' },
]

interface CloudStepsProps {
  // The one to do now, from 0
  current: number
  action?: ReactNode
}

// What to do next, for somebody who has just been let in
export const CloudSteps = ({ current, action }: CloudStepsProps) => (
  <ol className='grid shrink-0 grid-cols-3 gap-px overflow-hidden rounded-2xl bg-separator'>
    {STEPS.map(({ icon: Icon, title, text }, index) => {
      const isDone = index < current
      const isCurrent = index === current
      return (
        <li
          key={title}
          aria-current={isCurrent ? 'step' : undefined}
          className={cn('flex flex-col bg-surface p-5', isCurrent && 'bg-surface-secondary')}
        >
          <span
            className={cn(
              'flex size-10 items-center justify-center rounded-xl',
              isCurrent
                ? 'bg-linear-to-br from-[#2f8df0] to-[#7cc6ff] text-white'
                : 'bg-surface-tertiary text-muted',
            )}
          >
            {isDone ? <CheckIcon fontSize={20} /> : <Icon fontSize={20} />}
          </span>
          <h2 className={cn('mt-3 text-sm font-bold', !isCurrent && 'text-muted')}>
            {index + 1}. {title}
          </h2>
          <p className='mt-1 text-sm text-muted'>{text}</p>
          {isCurrent && action && <div className='mt-4'>{action}</div>}
        </li>
      )
    })}
  </ol>
)

// In the Cloud, but nothing runs yet
export const CloudFirstGame = () => {
  const router = useRouter()
  const { isBusy } = useWork()
  if (isBusy) return null
  return (
    <CloudSteps
      action={
        <Button
          className='cloud-button'
          onPress={() => void navigateWithPageTransition(router, '/dashboard')}
        >
          Choose a game
        </Button>
      }
      current={1}
    />
  )
}
