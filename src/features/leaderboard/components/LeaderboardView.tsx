import type { ReactNode, Ref } from 'react'
import type { Board, BoardMetric, BoardPeriod } from '../types'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoards } from '../hooks/useBoards'
import { useHasReached } from '../hooks/useHasReached'
import { useMembership } from '../hooks/useMembership'
import { rank, winnersOf } from '../utils/boards'
import { BOARD_STYLES, formatScore } from '../utils/metrics'
import { formatBoardMonth, monthName, timeUntil } from '../utils/time'
import { EveryonePanel } from './EveryonePanel'
import { LeaderboardSetting } from './LeaderboardSetting'
import { MyBar } from './MyBar'
import { PlayerRow } from './PlayerRow'
import { Podium } from './Podium'
import { WelcomeModal } from './WelcomeModal'
import {
  Button,
  cn,
  Modal,
  Skeleton,
  Tab,
  TabIndicator,
  TabList,
  TabListContainer,
  TabsRoot,
} from '@heroui/react'
import { metricColors } from '@/features/stats/utils/metrics'
import { PageBody } from '@/shared/components/dashboard/PageBody'
import { PageToolbar } from '@/shared/components/dashboard/PageToolbar'
import { ModalDragRegion } from '@/shared/components/ModalDragRegion'
import { ClockIcon, SettingsIcon, TrophyIcon } from '@/shared/icons'
import { usePlatformStore } from '@/shared/stores/platformStore'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'
import { switchViewWithTransition } from '@/shared/utils/pageTransition'

// Nobody scrolls further, and somebody below this still has their own place at the bottom
const MOST_ROWS = 100

const PERIODS: BoardPeriod[] = ['month', 'last', 'all']

const WELCOMED_STORAGE_KEY = 'leaderboardWelcomed'

const readWelcomed = () => {
  try {
    const accounts: unknown = JSON.parse(localStorage.getItem(WELCOMED_STORAGE_KEY) ?? '[]')
    return Array.isArray(accounts) ? accounts.map(String) : []
  } catch {
    return []
  }
}

const METRIC_STORAGE_KEY = 'leaderboardMetric'

// The board that was open last time, or the first one
const readMetric = () =>
  BOARD_STYLES.find(style => style.id === localStorage.getItem(METRIC_STORAGE_KEY))?.id ??
  BOARD_STYLES[0].id

// "New race in 2 days", counting down to minutes at the end
const Countdown = ({ endsAt }: { endsAt: number }) => {
  const { t, i18n } = useTranslation()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 20 * 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <span className='flex items-center gap-1.5 text-sm font-semibold text-muted'>
      <ClockIcon fontSize={17} />
      {t('dashboard.leaderboard.nextRace', { when: timeUntil(endsAt, now, i18n.language) })}
    </span>
  )
}

interface BoardContentProps {
  board: Board
  metric: BoardMetric
  ranked: ReturnType<typeof rank>
  winners: Set<string>
  myId: string | null
  myRowRef: Ref<HTMLLIElement>
}

const BoardContent = ({ board, metric, ranked, winners, myId, myRowRef }: BoardContentProps) => {
  const { t, i18n } = useTranslation()
  const format = (value: number) => formatScore(metric, value, i18n.language)

  return (
    <>
      <section
        // So that it plays again for another board
        key={`${metric}-${board.period}`}
        className='leaderboard-stage relative min-h-72 shrink-0 overflow-hidden rounded-3xl'
      >
        <span aria-hidden className='leaderboard-rays' />
        {board.isFinal && (
          <span className='absolute top-4 left-5 z-1 flex items-center gap-1.5 rounded-full bg-black/30 px-3 py-1 text-xs font-bold text-[#ffe28a]'>
            <TrophyIcon fontSize={14} />
            {t('dashboard.leaderboard.final', { month: formatBoardMonth(board, i18n.language) })}
          </span>
        )}
        {ranked.length > 0 ? (
          <div className='flex min-h-72 items-end'>
            <Podium format={format} players={ranked.slice(0, 3)} />
          </div>
        ) : (
          <p className='relative flex min-h-72 items-center justify-center px-6 text-center text-lg font-bold'>
            {t('dashboard.leaderboard.empty')}
          </p>
        )}
      </section>
      <div className='flex flex-col items-start gap-4 @4xl:flex-row'>
        {ranked.length > 0 && (
          <ol className='flex w-full min-w-0 flex-1 flex-col gap-1 rounded-3xl border border-border bg-surface p-2.5'>
            {ranked.slice(0, MOST_ROWS).map(player => (
              <PlayerRow
                key={player.id}
                ref={player.id === myId ? myRowRef : undefined}
                best={ranked[0].value}
                format={format}
                isMe={player.id === myId}
                isWinner={winners.has(player.id)}
                player={player}
              />
            ))}
          </ol>
        )}
        <aside
          className={cn(
            'flex w-full shrink-0 flex-col gap-3',
            ranked.length > 0 && '@4xl:sticky @4xl:top-0 @4xl:w-72',
          )}
        >
          <EveryonePanel board={board} isAlone={ranked.length === 0} />
          {!board.isFinal && (
            <p className='flex items-start gap-2 px-2 text-xs text-muted'>
              <ClockIcon className='mt-px' fontSize={14} />
              {t('dashboard.leaderboard.delay')}
            </p>
          )}
        </aside>
      </div>
    </>
  )
}

// The public leaderboard: one board per thing SGI counts, by month and for all time. Everyone can look,
// and nothing about the user is sent until they join.
export const LeaderboardView = ({ tabs }: { tabs: ReactNode }) => {
  const { t, i18n } = useTranslation()
  const account = useSessionStore(state => state.account)
  const accountKey = account ? getAccountKey(account) : ''
  const forceReducedMotion = usePlatformStore(state => state.forceReducedMotion) === true
  const [metric, setMetric] = useState<BoardMetric>(readMetric)
  // Not remembered: this month is the race that's on
  const [period, setPeriod] = useState<BoardPeriod>('month')
  const [welcomed, setWelcomed] = useState(readWelcomed)
  const [isWelcomeOpen, setIsWelcomeOpen] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const { boards, failed, retry } = useBoards()
  const { id, canJoin, isBusy, join } = useMembership()
  const [myRowRef, hasReachedMe] = useHasReached()
  const board = boards?.current[period] ?? null
  const last = boards?.current.last ?? null
  const earlier = (period !== 'last' && boards?.earlier[period]) || null

  // Every board at once, because each tile shows the user's place on its own
  const ranked = useMemo(
    () =>
      new Map(BOARD_STYLES.map(style => [style.id, board ? rank(board, style.id, earlier) : []])),
    [board, earlier],
  )
  const winners = useMemo(
    () => (period === 'month' ? winnersOf(last, metric) : new Set<string>()),
    [last, metric, period],
  )

  const answer = () => {
    setIsWelcomeOpen(false)
    if (welcomed.includes(accountKey)) return
    const accounts = [...welcomed, accountKey]
    setWelcomed(accounts)
    localStorage.setItem(WELCOMED_STORAGE_KEY, JSON.stringify(accounts))
  }

  const current = ranked.get(metric) ?? []
  const me = current.find(player => player.id === id) ?? null
  const next = me ? (current.findLast(({ value }) => value > me.value) ?? null) : null
  const style = BOARD_STYLES.find(other => other.id === metric) ?? BOARD_STYLES[0]
  const isFirstVisit = id === null && canJoin && !welcomed.includes(accountKey)

  return (
    <div
      className={cn('flex h-full flex-col', forceReducedMotion && 'leaderboard-still')}
      style={metricColors(style)}
    >
      <PageBody>
        <PageToolbar
          start={
            <div className='flex flex-wrap items-center gap-3'>
              {tabs}
              <TabsRoot
                selectedKey={period}
                onSelectionChange={key =>
                  switchViewWithTransition('tabs', () => setPeriod(key as BoardPeriod))
                }
              >
                <TabListContainer>
                  <TabList aria-label='Period'>
                    {PERIODS.map(option => (
                      <Tab
                        key={option}
                        className='whitespace-nowrap first-letter:uppercase'
                        id={option}
                      >
                        <span className='inline-block first-letter:uppercase'>
                          {option === 'all'
                            ? t('dashboard.leaderboard.allTime')
                            : monthName(option, i18n.language)}
                        </span>
                        <TabIndicator />
                      </Tab>
                    ))}
                  </TabList>
                </TabListContainer>
              </TabsRoot>
            </div>
          }
        >
          {period === 'month' && board?.endsAt && <Countdown endsAt={board.endsAt} />}
          <Button
            isIconOnly
            aria-label='Leaderboard settings'
            variant='secondary'
            onPress={() => setIsSettingsOpen(true)}
          >
            <SettingsIcon fontSize={18} />
          </Button>
        </PageToolbar>

        <div className='relative min-h-0 flex-1'>
          {/* A little further down than on other pages, since the selected tile glows */}
          <div className='page-content @container flex h-full flex-col gap-4 overflow-y-auto pt-[calc(var(--page-toolbar-height)+0.75rem)]! pb-28!'>
            <div className='grid shrink-0 grid-cols-2 gap-2.5 @2xl:grid-cols-4 @6xl:grid-cols-8'>
              {BOARD_STYLES.map(option => {
                const mine = ranked.get(option.id)?.find(player => player.id === id)
                return (
                  <button
                    key={option.id}
                    aria-pressed={option.id === metric}
                    className={cn(
                      'stats-tile group relative flex min-h-18 cursor-pointer flex-col justify-between gap-1 overflow-hidden rounded-2xl p-3 text-left outline-none',
                      'transition-[translate,box-shadow] duration-300 ease-out hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-focus',
                      option.id === metric && 'stats-tile--selected',
                    )}
                    style={metricColors(option)}
                    type='button'
                    onClick={() => {
                      localStorage.setItem(METRIC_STORAGE_KEY, option.id)
                      switchViewWithTransition('tabs', () => setMetric(option.id))
                    }}
                  >
                    <option.Icon
                      className='pointer-events-none absolute -right-3 -bottom-3 rotate-12 text-(--metric-to) opacity-20 transition-[scale] duration-300 group-hover:scale-110'
                      fontSize={62}
                    />
                    <span className='text-[13px] leading-tight font-semibold text-foreground/85'>
                      {t(option.labelKey)}
                    </span>
                    <span className='text-xl leading-none font-black tabular-nums'>
                      {mine ? `#${mine.place}` : '–'}
                    </span>
                  </button>
                )
              })}
            </div>
            {board && boards ? (
              <BoardContent
                board={board}
                metric={metric}
                myId={id ?? null}
                myRowRef={myRowRef}
                ranked={current}
                winners={winners}
              />
            ) : failed || boards ? (
              <div className='flex min-h-72 flex-col items-center justify-center gap-3 rounded-3xl border border-border bg-surface p-6 text-center'>
                <p className='text-sm text-muted'>
                  {t('common.errors.generic', { code: 'leaderboard_failed' })}
                </p>
                <Button size='sm' variant='secondary' onPress={retry}>
                  {t('common.actions.tryAgain')}
                </Button>
              </div>
            ) : (
              <Skeleton className='h-72 shrink-0 rounded-3xl' />
            )}
          </div>
          {id !== undefined && (
            <MyBar
              canJoin={canJoin}
              format={value => formatScore(metric, value, i18n.language)}
              hasJoined={id !== null}
              isHidden={hasReachedMe}
              isOver={board?.isFinal ?? false}
              me={me}
              next={next}
              onJoin={() => setIsWelcomeOpen(true)}
            />
          )}
        </div>
      </PageBody>

      <WelcomeModal
        isJoining={isBusy}
        isOpen={isWelcomeOpen || isFirstVisit}
        onDecline={answer}
        onJoin={async () => {
          if (await join()) answer()
        }}
      />
      <Modal isOpen={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
        <Modal.Backdrop>
          <ModalDragRegion />
          <Modal.Container size='lg'>
            <Modal.Dialog>
              <Modal.CloseTrigger />
              <Modal.Body className='pt-8'>
                <LeaderboardSetting />
              </Modal.Body>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
    </div>
  )
}
