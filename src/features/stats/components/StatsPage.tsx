import type { ReactNode } from 'react'
import type { Metric, Period } from '../types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useHistoryDetail, useHistoryTotals } from '../hooks/useStats'
import { addCounts, METRICS } from '../utils/metrics'
import {
  currentPeriod,
  dayKey,
  formatPeriod,
  monthKey,
  periodOrder,
  shiftPeriod,
  totalsIn,
} from '../utils/periods'
import { ProHighlights } from './ProHighlights'
import { RecapPromo } from './RecapPromo'
import { StatsChart } from './StatsChart'
import { StatTiles } from './StatTiles'
import { TopGames } from './TopGames'
import {
  Button,
  Skeleton,
  Tab,
  TabIndicator,
  TabList,
  TabListContainer,
  TabsRoot,
} from '@heroui/react'
import { PageBody } from '@/shared/components/dashboard/PageBody'
import { PageToolbar } from '@/shared/components/dashboard/PageToolbar'
import { ChevronLeftIcon, ChevronRightIcon } from '@/shared/icons'
import { useRecapStore } from '@/shared/stores/recapStore'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'
import { switchViewWithTransition } from '@/shared/utils/pageTransition'
import { hasGamerAccess } from '@/shared/utils/subscriptionAccess'

// "month" and "year" in the user's language, from the system rather than our translations
const lengthName = (field: 'month' | 'year', language: string) =>
  new Intl.DisplayNames(language, { type: 'dateTimeField' }).of(field) ?? field

// What SGI did for the account, by month or year. Everyone gets the totals. Each day, the top games and
// what PRO did are part of Gamer, and aren't recorded without it.
// `tabs` switches back to the leaderboard, see LeaderboardPage.
export const StatsPage = ({ tabs }: { tabs: ReactNode }) => {
  const { i18n } = useTranslation()
  const account = useSessionStore(state => state.account)
  const isGamer = useSubscriptionStore(state => hasGamerAccess(state.subscriptionTier))
  const { totals } = useHistoryTotals()
  const [chosenPeriod, setPeriod] = useState<Period | null>(null)
  const [metric, setMetric] = useState<Metric>('idleSecs')
  const recapYear = useRecapStore(state => state.year)
  const now = currentPeriod()
  // Without Gamer only months are known, so it starts with the view that shows all of them
  const period = chosenPeriod ?? (isGamer ? now : { ...now, month: null })
  const detail = useHistoryDetail(period, totals, isGamer)

  if (!account) return null

  const isYear = period.month === null
  const isLatest = periodOrder(period) >= periodOrder(isYear ? { ...now, month: null } : now)
  const firstMonth = Object.keys(totals ?? {}).sort()[0]
  const [firstYear, firstMonthNumber] = firstMonth?.split('-').map(Number) ?? [now.year, now.month]
  const isEarliest =
    periodOrder(period) <= periodOrder({ year: firstYear, month: isYear ? null : firstMonthNumber })

  // One per day of the month, or per month of the year
  const bucketCount = isYear ? 12 : new Date(period.year, period.month ?? 1, 0).getDate()
  const buckets = Array.from({ length: bucketCount }, (_, index) =>
    period.month === null
      ? (totals?.[monthKey(period.year, index + 1)] ?? {})
      : (detail?.days[dayKey(period.year, period.month, index + 1)] ?? {}),
  )
  const isLocked = !isGamer && !isYear
  const previous = addCounts(totalsIn(totals ?? {}, shiftPeriod(period, -1)))
  const total = addCounts(totalsIn(totals ?? {}, period))
  const selected = METRICS.find(({ id }) => id === metric) ?? METRICS[0]

  return (
    <div className='flex h-full flex-col'>
      <PageBody>
        <PageToolbar
          start={
            <div className='flex flex-wrap items-center gap-3'>
              {tabs}
              <TabsRoot
                selectedKey={isYear ? 'year' : 'month'}
                onSelectionChange={key =>
                  switchViewWithTransition('tabs', () =>
                    setPeriod({
                      year: period.year,
                      // The latest month there can be anything for
                      month: key === 'year' ? null : period.year === now.year ? now.month : 12,
                    }),
                  )
                }
              >
                <TabListContainer>
                  <TabList aria-label='Period'>
                    {(['month', 'year'] as const).map(field => (
                      <Tab key={field} className='whitespace-nowrap capitalize' id={field}>
                        {lengthName(field, i18n.language)}
                        <TabIndicator />
                      </Tab>
                    ))}
                  </TabList>
                </TabListContainer>
              </TabsRoot>
              <div className='flex items-center gap-1'>
                <Button
                  isIconOnly
                  aria-label='Earlier'
                  isDisabled={isEarliest}
                  size='sm'
                  variant='ghost'
                  onPress={() => setPeriod(shiftPeriod(period, -1))}
                >
                  <ChevronLeftIcon fontSize={18} />
                </Button>
                <span className='min-w-32 text-center text-sm font-semibold first-letter:uppercase'>
                  {formatPeriod(period, i18n.language)}
                </span>
                <Button
                  isIconOnly
                  aria-label='Later'
                  isDisabled={isLatest}
                  size='sm'
                  variant='ghost'
                  onPress={() => setPeriod(shiftPeriod(period, 1))}
                >
                  <ChevronRightIcon fontSize={18} />
                </Button>
              </div>
            </div>
          }
        />
        {/* A little further down than on other pages, since the selected card glows */}
        <div className='page-content @container flex flex-1 flex-col gap-4 overflow-y-auto pt-[calc(var(--page-toolbar-height)+0.75rem)]!'>
          {!totals ? (
            <Skeleton className='h-96 shrink-0 rounded-3xl' />
          ) : (
            <>
              <StatTiles
                buckets={isLocked ? [] : buckets}
                metric={metric}
                previous={previous}
                total={total}
                onMetricChange={setMetric}
              />
              <div className='flex flex-col gap-4 @4xl:flex-row'>
                <StatsChart
                  buckets={buckets}
                  isLocked={isLocked}
                  period={period}
                  previous={previous[metric] ?? 0}
                  style={selected}
                  total={total[metric] ?? 0}
                  onMetricChange={setMetric}
                  onMonthPress={month => {
                    const next = { year: period.year, month }
                    if (periodOrder(next) <= periodOrder(now)) setPeriod(next)
                  }}
                />
                {recapYear !== null && (
                  <RecapPromo
                    total={addCounts(totalsIn(totals, { year: recapYear, month: null }))}
                    year={recapYear}
                  />
                )}
              </div>
              <div className='flex flex-col items-stretch gap-4 @3xl:flex-row'>
                <TopGames games={detail?.games ?? []} isLocked={!isGamer} style={selected} />
                <ProHighlights isLocked={!isGamer} total={total} />
              </div>
            </>
          )}
        </div>
      </PageBody>
    </div>
  )
}
