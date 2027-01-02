import type { ReactNode } from 'react'
import type { Board, BoardMetric, BoardPeriod } from '../types'
import type { BoardStyle } from '../utils/metrics'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoards } from '../hooks/useBoards'
import { useMembership } from '../hooks/useMembership'
import { nextPlace, playersWithoutScore, rank, winnersOf } from '../utils/boards'
import { BOARD_STYLES, formatScore } from '../utils/metrics'
import { formatBoardMonth, formatMadeAt, monthName, timeUntil } from '../utils/time'
import { BoardTile } from './BoardTile'
import { EveryonePanel } from './EveryonePanel'
import { JoinBar } from './JoinBar'
import { LeaderboardSetting } from './LeaderboardSetting'
import { MyCard } from './MyCard'
import { PlayerList } from './PlayerList'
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
import { HashIcon, RaceIcon, SettingsIcon, TrophyIcon } from '@/shared/icons'
import { usePlatformStore } from '@/shared/stores/platformStore'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'
import { switchViewWithTransition } from '@/shared/utils/pageTransition'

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
      <RaceIcon fontSize={17} />
      {t('dashboard.leaderboard.nextRace', { when: timeUntil(endsAt, now, i18n.language) })}
    </span>
  )
}

interface BoardContentProps {
  board: Board
  style: BoardStyle
  ranked: ReturnType<typeof rank>
  // Shown below them without a place, to fill the list
  unranked: ReturnType<typeof playersWithoutScore>
  winners: Set<string>
  myId: string | null
  myCard: ReactNode
}

const BoardContent = ({
  board,
  style,
  ranked,
  unranked,
  winners,
  myId,
  myCard,
}: BoardContentProps) => {
  const { t, i18n } = useTranslation()
  const metric = style.id
  const format = (value: number) => formatScore(metric, value, i18n.language)
  const listed = [...ranked, ...unranked]

  return (
    <>
      <section className='leaderboard-stage relative min-h-72 shrink-0 overflow-hidden rounded-3xl'>
        <span aria-hidden className='leaderboard-rays' />
        {board.isFinal && (
          <span className='absolute top-4 left-5 z-1 flex items-center gap-1.5 rounded-full bg-black/30 px-3 py-1 text-xs font-bold text-[#ffe28a]'>
            <TrophyIcon fontSize={14} />
            {t('dashboard.leaderboard.final', { month: formatBoardMonth(board, i18n.language) })}
          </span>
        )}
        {ranked.length > 0 ? (
          // So that they go up again for another board. Not the whole section, or the rays would start over.
          <div key={`${metric}-${board.period}`} className='flex min-h-72 items-end'>
            <Podium format={format} players={ranked.slice(0, 3)} />
          </div>
        ) : (
          <p className='relative flex min-h-72 items-center justify-center px-6 text-center text-lg font-bold'>
            {t('dashboard.leaderboard.empty')}
          </p>
        )}
      </section>
      <div className='flex flex-col items-start gap-4 @4xl:flex-row'>
        {listed.length > 0 && (
          <div className='w-full min-w-0 flex-1 rounded-3xl border border-border bg-surface p-2.5'>
            {/* Lines up with PlayerRow's columns */}
            <div className='flex items-center gap-3 px-4 pt-1.5 pb-2.5 text-xs font-semibold text-muted'>
              <span
                aria-label='Rank'
                className='mr-12 flex w-10 shrink-0 justify-center'
                role='img'
              >
                <HashIcon fontSize={14} />
              </span>
              <span className='min-w-0 flex-1 truncate'>{t('common.manualAdd.nameLabel')}</span>
              <span className='shrink-0'>{t(style.labelKey)}</span>
            </div>
            <PlayerList
              key={`${metric}-${board.period}`}
              format={format}
              myId={myId}
              players={listed}
              winners={winners}
            />
          </div>
        )}
        <aside
          className={cn(
            // In a small window it dissolves, so that the user's own card can go above the list
            'contents shrink-0 flex-col gap-3 @4xl:flex @4xl:w-full',
            listed.length > 0 && '@4xl:sticky @4xl:top-0 @4xl:w-72',
          )}
        >
          {myCard}
          <EveryonePanel board={board} isAlone={listed.length === 0} />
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
  // Last month is over, so nobody can still get on it
  const unranked =
    period === 'last' ? [] : playersWithoutScore(boards?.current.all ?? null, current)
  const me = current.find(player => player.id === id) ?? null
  const next = me && nextPlace(current, me)
  const style = BOARD_STYLES.find(other => other.id === metric) ?? BOARD_STYLES[0]
  const isInvited = id === null && canJoin
  const isFirstVisit = isInvited && !welcomed.includes(accountKey)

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
          {board && !board.isFinal && (
            <div className='flex flex-col items-end text-right'>
              {period === 'month' && board.endsAt && <Countdown endsAt={board.endsAt} />}
              <span className='text-xs text-muted'>
                {t('dashboard.leaderboard.updatedAt', {
                  time: formatMadeAt(board, i18n.language),
                })}
              </span>
            </div>
          )}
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
          <div
            className={cn(
              'page-content @container flex h-full flex-col gap-4 overflow-y-auto pt-[calc(var(--page-toolbar-height)+0.75rem)]!',
              isInvited && 'pb-28!',
            )}
          >
            <div className='grid shrink-0 grid-cols-2 gap-2.5 @2xl:grid-cols-4'>
              {BOARD_STYLES.map(option => (
                <BoardTile
                  key={option.id}
                  isLoading={!board}
                  isSelected={option.id === metric}
                  myId={id ?? null}
                  ranked={ranked.get(option.id) ?? []}
                  style={option}
                  onSelect={() => {
                    localStorage.setItem(METRIC_STORAGE_KEY, option.id)
                    switchViewWithTransition('tabs', () => setMetric(option.id))
                  }}
                />
              ))}
            </div>
            {board && boards ? (
              <BoardContent
                board={board}
                style={style}
                myId={id ?? null}
                myCard={
                  id !== undefined &&
                  !isInvited && (
                    <MyCard
                      format={value => formatScore(metric, value, i18n.language)}
                      hasJoined={id !== null}
                      isOver={board.isFinal}
                      me={me}
                      next={next}
                    />
                  )
                }
                ranked={current}
                unranked={unranked}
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
          {isInvited && <JoinBar onJoin={() => setIsWelcomeOpen(true)} />}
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
