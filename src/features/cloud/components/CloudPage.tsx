import type { ReactNode } from 'react'
import type { CloudAccount, CloudAnswers } from '../types'
import { useEffect, useState } from 'react'
import { useCloudMembership } from '../hooks/useCloudMembership'
import { formatCloudDeadline } from '../utils'
import { AddToCloudModal } from './AddToCloudModal'
import { CloudControls } from './CloudControls'
import { CloudShade, CloudSky } from './CloudSky'
import { CloudFirstGame, CloudSteps, CloudSummary } from './CloudSummary'
import { ConnectPhoneModal } from './ConnectPhoneModal'
import { DevicesModal } from './DevicesModal'
import { JoinBetaModal } from './JoinBetaModal'
import { Button, cn, Spinner } from '@heroui/react'
import { useRouter } from 'next/router'
import { AppTooltip } from '@/shared/components/AppTooltip'
import {
  CardFarmingIcon,
  CheckIcon,
  CloudIcon,
  ExchangeIcon,
  IdlingIcon,
  ListIcon,
  LockIcon,
  MessagesIcon,
  PhoneIcon,
  UsersIcon,
} from '@/shared/icons'
import { useAccountSummaryStore } from '@/shared/stores/accountSummaryStore'
import { useCloudStore } from '@/shared/stores/cloudStore'
import { useIdlingStore } from '@/shared/stores/idlingStore'
import { usePlayingSessionStore } from '@/shared/stores/playingSessionStore'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'
import { DISCORD_URL, openExternalLink } from '@/shared/utils/links'

const Notice = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className='flex shrink-0 items-center gap-4 rounded-2xl bg-surface p-5'>
    <span className='cloud-nav flex size-11 shrink-0 items-center justify-center rounded-xl text-white'>
      <CloudIcon fontSize={22} />
    </span>
    <div>
      <h2 className='text-base font-bold'>{title}</h2>
      <div className='text-sm text-muted'>{children}</div>
    </div>
  </section>
)

// What it will be at launch. The window for joining says what the beta has already.
const FEATURES = [
  {
    icon: IdlingIcon,
    title: 'Day and night',
    text: "No hour limits. Pauses while you play and resumes automatically when you're done.",
  },
  {
    icon: UsersIcon,
    title: '5 Steam accounts',
    text: 'Each one with its own games, queue and settings.',
  },
  {
    icon: PhoneIcon,
    title: 'Control from your phone',
    text: "See what's running, and start or stop games and features from anywhere.",
  },
  {
    icon: CardFarmingIcon,
    title: 'Cards and achievements',
    text: 'Farm cards and unlock achievements with your existing lists and settings.',
  },
  {
    icon: LockIcon,
    title: 'You stay in control',
    text: 'Your password never reaches us, and you can sign Cloud out at any time.',
  },
  {
    icon: ExchangeIcon,
    title: 'Switch any time',
    text: 'Move an account between the cloud and this PC with one click.',
  },
]

const Features = () => (
  <div className='grid grid-cols-2 gap-3.5 xl:grid-cols-3'>
    {FEATURES.map(({ icon: Icon, title, text }) => (
      <section key={title} className='rounded-2xl bg-surface p-5'>
        <span className='flex size-10 items-center justify-center rounded-xl bg-linear-to-br from-[#2f8df0] to-[#7cc6ff] text-white'>
          <Icon fontSize={21} />
        </span>
        <h2 className='mt-3 text-sm font-bold'>{title}</h2>
        <p className='mt-1 text-sm text-muted'>{text}</p>
      </section>
    ))}
  </div>
)

const describe = (
  status: CloudAccount['status'] | undefined,
  isIdling: boolean,
  isPaused: boolean,
) => {
  switch (status) {
    case undefined:
      return [
        'Your Steam library,\nrunning in the cloud.',
        'Switch off your PC and let Cloud do the idling, farming and unlocking.',
      ]
    case 'running':
      if (isPaused) {
        return ['Paused while you play.', 'It resumes automatically about a minute after you stop.']
      }
      return isIdling
        ? [
            'Everything is running.',
            'You can turn off your PC, and everything will continue to run.',
          ]
        : ['Your Cloud is ready.', 'Start a game, and it keeps running with your PC off.']
    case 'starting':
      return ['Starting...', 'This only takes a few seconds.']
    case 'signed_out':
      return ['Steam signed you out.', 'Sign in again, and it resumes where it left off.']
    case 'paused':
      return ['Down for maintenance.', "It resumes automatically when we're done."]
    case 'stopped':
      return ['Your Cloud is off.', 'Run it in the cloud again whenever you like.']
  }
}

// Steam Game Idler Cloud. During the beta everything on it is plain English in the components, since
// most of it is only there for a few weeks.
export const CloudPage = () => {
  const router = useRouter()
  const account = useSessionStore(state => state.account)
  const { membership, failed, canApply, isBusy, apply, connect, refresh } = useCloudMembership()
  const [isJoining, setIsJoining] = useState(false)
  const [isAdding, setIsAdding] = useState(false)
  const [isConnecting, setIsConnecting] = useState(false)
  const [isListing, setIsListing] = useState(false)
  const accountKey = account ? getAccountKey(account) : ''
  const cloud = useCloudStore(state => state.states[accountKey])
  // Until it's handed over what runs changes a few times, which would only make the page jump
  const isMoving = useCloudStore(state => Boolean(state.moving[accountKey]))
  const name = useAccountSummaryStore(state => state.summaries[accountKey]?.personaName)
  const isPaused = usePlayingSessionStore(state => Boolean(state.entries[accountKey]))
  const isIdling = useIdlingStore(state => state.appIds.length > 0)

  // Not only every few minutes: whoever opens the page wants to know now
  useEffect(() => {
    refresh()
  }, [refresh])

  // "Set it up" in the window that says they're in. Only once the connection is there, which adding needs
  const canAdd = membership?.status === 'accepted' && Boolean(cloud?.online)
  const isAddingNext = useCloudStore(state => state.isAddingNext)
  useEffect(() => {
    if (!canAdd || !isAddingNext) return
    useCloudStore.getState().setAddingNext(false)
    if (cloud?.accounts.length === 0) setIsAdding(true)
  }, [canAdd, cloud, isAddingNext])

  useEffect(() => {
    if (!account) router.replace('/')
  }, [account, router])

  if (!account) return null

  const status = membership === null ? 'new' : membership?.status
  const cloudAccount =
    status === 'accepted' && account.mode === 'agent'
      ? cloud?.accounts.find(({ username }) => username === account.username.toLowerCase())
      : undefined
  const isSettled = cloudAccount?.status === 'running' && !isMoving
  const [title, subtitle] = describe(
    isMoving && cloudAccount?.status === 'running' ? 'starting' : cloudAccount?.status,
    isIdling,
    isPaused,
  )
  const canJoin = canApply && (status === 'new' || status === 'missed')

  const join = async (answers: CloudAnswers, email: string) => {
    if (await apply(answers, email)) setIsJoining(false)
  }

  return (
    <div className='isolate flex h-full flex-col gap-3.5 overflow-x-hidden overflow-y-auto p-6'>
      <CloudShade />
      <div className='cloud-glow relative shrink-0'>
        <header className='relative overflow-hidden rounded-3xl px-9 pt-8 pb-14 text-white'>
          <CloudSky />
          <div className='relative'>
            <h1 className='cloud-title text-4xl leading-tight font-extrabold tracking-tight whitespace-pre-line'>
              {title}
            </h1>
            <p className='cloud-title mt-2 max-w-[62%] font-medium text-balance'>{subtitle}</p>
            <div
              className={cn(
                'mt-5 flex min-h-11 items-center gap-4',
                status === 'accepted' && 'hidden',
              )}
            >
              {canJoin && (
                <div className='flex items-center gap-4 max-lg:flex-col max-lg:items-start max-lg:gap-2'>
                  <Button
                    className='bg-white font-bold text-[#0b0c0e] hover:bg-white/90'
                    size='lg'
                    onPress={() => setIsJoining(true)}
                  >
                    <CloudIcon fontSize={19} />
                    Join the beta
                  </Button>
                  <span className='cloud-title text-sm font-semibold'>
                    The beta is a free, limited test.
                    <br />
                    With new spots opening every week
                  </span>
                </div>
              )}
              {status === 'waiting' && (
                <span className='flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-[#0b0c0e]'>
                  <CheckIcon fontSize={18} />
                  You&apos;re on the list!
                </span>
              )}
              {canApply && membership === undefined && !failed && <Spinner color='current' />}
            </div>
          </div>
        </header>
      </div>

      {!canApply && (
        <Notice title='Cloud needs Steam Sign-in'>
          You&apos;re using Local Sign-in, which only works with Steam on this PC. Add your account
          with Steam Sign-in to join.
        </Notice>
      )}
      {canApply && membership === undefined && failed && (
        <Notice title="The Cloud can't be reached right now">
          <button
            className='cursor-pointer font-semibold underline'
            type='button'
            onClick={refresh}
          >
            Try again
          </button>
        </Notice>
      )}
      {status === 'waiting' && (
        <Notice title="We'll let you know when it's your turn">
          New spots open every week. Didn&apos;t leave an email? Check back here occasionally.
        </Notice>
      )}
      {cloudAccount && (
        <>
          <CloudControls
            isPaused={isPaused}
            cloudAccount={cloudAccount}
            isOnline={Boolean(cloud?.online)}
            onSignIn={() => setIsAdding(true)}
          />
          {isSettled && (
            <>
              <CloudFirstGame />
              <CloudSummary
                isPaused={isPaused}
                cloudAccount={cloudAccount}
                isOnline={Boolean(cloud?.online)}
              />
            </>
          )}
          <section className='flex shrink-0 items-center gap-4 rounded-2xl bg-surface p-5'>
            <span className='flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface-secondary'>
              <PhoneIcon fontSize={22} />
            </span>
            <div className='min-w-0 flex-1'>
              <h2 className='text-base font-bold'>Control from your phone</h2>
              <p className='text-sm text-muted'>
                See what&apos;s running, and start or stop games and features from anywhere.
              </p>
            </div>
            <div className='flex shrink-0 gap-2'>
              <Button
                isDisabled={!cloud?.online}
                variant='secondary'
                onPress={() => setIsConnecting(true)}
              >
                Connect a phone
              </Button>
              <AppTooltip.Root delay={300}>
                <Button
                  isIconOnly
                  aria-label='Connected devices'
                  isDisabled={!cloud?.online}
                  variant='secondary'
                  onPress={() => setIsListing(true)}
                >
                  <ListIcon fontSize={18} />
                </Button>
                <AppTooltip.Content>Connected devices</AppTooltip.Content>
              </AppTooltip.Root>
            </div>
          </section>
        </>
      )}
      {status === 'accepted' && !cloudAccount && (
        <Notice title="You're in!">
          {membership?.startBy
            ? `Add your account before ${formatCloudDeadline(membership.startBy)}, or your spot may go to another person.`
            : 'Your spot is ready.'}
        </Notice>
      )}
      {status === 'accepted' && !cloudAccount && (
        <CloudSteps
          action={
            <Button
              className='cloud-button'
              isDisabled={!cloud?.online}
              onPress={() => setIsAdding(true)}
            >
              Add {name ?? 'your account'}
            </Button>
          }
          current={0}
        />
      )}
      {status === 'missed' && (
        <Notice title='Your spot went to somebody else'>
          You were in, but didn&apos;t add an account in time. You can join again above.
        </Notice>
      )}
      {status === 'declined' && (
        <Notice title='Your time in the beta is over'>
          Thanks for helping out! What you had in the Cloud was deleted, and your lists and settings
          are still on this PC.
        </Notice>
      )}

      {!cloudAccount && status !== 'accepted' && <Features />}
      {status === 'accepted' && (
        <section className='flex shrink-0 items-center gap-4 rounded-2xl bg-surface p-5'>
          <span className='flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface-secondary'>
            <MessagesIcon fontSize={22} />
          </span>
          <div className='min-w-0 flex-1'>
            <h2 className='text-base font-bold'>Something not right?</h2>
            <p className='text-sm text-muted'>
              Tell us on Discord, and add your log file if you can. It&apos;s in Settings → Debug →
              View log file.
            </p>
          </div>
          <Button variant='secondary' onPress={() => openExternalLink(DISCORD_URL)}>
            Report a problem
          </Button>
        </section>
      )}
      <DevicesModal isOpen={isListing} onClose={() => setIsListing(false)} />
      <ConnectPhoneModal isOpen={isConnecting} onClose={() => setIsConnecting(false)} />
      <AddToCloudModal
        isOpen={isAdding}
        name={name ?? 'your account'}
        onClose={() => setIsAdding(false)}
      />
      <JoinBetaModal
        isBusy={isBusy}
        isOpen={isJoining}
        onClose={() => setIsJoining(false)}
        onConnect={async () => {
          if (await connect()) setIsJoining(false)
        }}
        onJoin={join}
      />
    </div>
  )
}
