import type { HistoryCounts } from '@/features/stats/types'
import type { AccountKey, SignedInAccount } from '@/shared/stores/sessionStore'
import type { ReactNode } from 'react'
import type { AccountActivity, AccountFeature } from '../types'
import { useTranslation } from 'react-i18next'
import {
  ACCOUNT_FEATURES,
  canStartFeature,
  FEATURE_LABEL_KEYS,
  isFeatureRunning,
} from '../utils/accountFeatures'
import { Avatar, Button, cn, Skeleton } from '@heroui/react'
import { TierBadge } from '@/shared/components/TierBadge'
import {
  AchievementUnlockerIcon,
  CardFarmingIcon,
  ClockIcon,
  ExchangeIcon,
  FreeGamesIcon,
} from '@/shared/icons'
import { useAccountSummaryStore } from '@/shared/stores/accountSummaryStore'
import { useAgentReauthStore } from '@/shared/stores/agentReauthStore'
import { usePlayingSessionStore } from '@/shared/stores/playingSessionStore'

interface AccountOverviewCardProps {
  accountKey: AccountKey
  account: SignedInAccount
  activity: AccountActivity | undefined
  today: HistoryCounts | undefined
  isActive: boolean
  // More accounts than the plan allows, see computeAllowedAccountKeys
  // The plan it takes to use this account, or null if the user's own already does
  requiredTier: 'casual' | 'gamer' | null
  pendingFeature: AccountFeature | 'manual' | null
  onSwitch: () => void
  onReauth: () => void
  onStart: (feature: AccountFeature) => void
  onStop: (feature: AccountFeature | 'manual') => void
}

const useRelativeTime = () => {
  const { i18n } = useTranslation()
  const format = new Intl.RelativeTimeFormat(i18n.language, { numeric: 'always', style: 'short' })
  return (atMs: number) => {
    const minutes = Math.max(1, Math.round((atMs - Date.now()) / 60_000))
    if (minutes < 60) return format.format(minutes, 'minute')
    return minutes < 48 * 60
      ? format.format(Math.round(minutes / 60), 'hour')
      : format.format(Math.round(minutes / 1440), 'day')
  }
}

const FeatureRow = ({
  label,
  detail,
  action,
}: {
  label: string
  detail: string | null
  action: ReactNode
}) => (
  <div className='flex min-h-11 items-center gap-3'>
    <div className='flex min-w-0 flex-1 flex-col'>
      <span className='truncate text-sm font-medium text-foreground' title={label}>
        {label}
      </span>
      {detail && (
        <span className='truncate text-xs text-muted tabular-nums' title={detail}>
          {detail}
        </span>
      )}
    </div>
    {action}
  </div>
)

// One account in the accounts overview: what it's doing, what it did today, and a start or stop button
// for each feature.
export const AccountOverviewCard = ({
  accountKey,
  account,
  activity,
  today,
  isActive,
  requiredTier,
  pendingFeature,
  onSwitch,
  onReauth,
  onStart,
  onStop,
}: AccountOverviewCardProps) => {
  const { t, i18n } = useTranslation()
  const relativeTime = useRelativeTime()
  const summary = useAccountSummaryStore(state => state.summaries[accountKey])
  const reauthReason = useAgentReauthStore(state => state.entries[accountKey])
  const isPaused = usePlayingSessionStore(state => accountKey in state.entries)

  const name =
    summary?.personaName || (account.mode === 'agent' ? account.username : account.steamId)
  const manualCount = activity?.claims.manual?.length ?? 0
  const isRunning =
    activity !== undefined &&
    (manualCount > 0 || ACCOUNT_FEATURES.some(feature => isFeatureRunning(activity, feature)))

  const status = reauthReason
    ? {
        text: t(
          reauthReason === 'sessionEnded'
            ? 'dashboard.sidebar.accountSwitcher.reauth.sessionEnded.badge'
            : 'dashboard.sidebar.accountSwitcher.reauth.badge',
        ),
        className: 'text-danger',
      }
    : isPaused
      ? { text: t('common.status.paused'), className: 'text-warning' }
      : isRunning
        ? { text: t('common.status.running'), className: 'text-success' }
        : {
            text: t(
              account.mode === 'agent'
                ? 'dashboard.sidebar.accountSwitcher.modeAgent'
                : 'dashboard.sidebar.accountSwitcher.modeLocal',
            ),
            className: 'text-muted',
          }

  const firstGame = (games: { name: string }[]) =>
    games.length > 1 ? `${games[0].name} +${games.length - 1}` : games[0]?.name

  const queueLabel = t('common.tabs.queue')
  const idlingLabel = t('dashboard.sidebar.nav.idling')

  // What matters first, since a long game name gets cut off at the end
  const detailOf = (feature: AccountFeature) => {
    if (!activity) return null
    if (feature === 'cardFarming') {
      const { active, isFarming } = activity.farming
      if (!isFarming || active.length === 0) return null
      const count = active.reduce((total, game) => total + game.remaining, 0)
      const drops = t('dashboard.cardFarming.progress.dropsRemaining', { count })
      return `${drops} · ${firstGame(active)}`
    }
    if (feature === 'achievementUnlocker') {
      const { active, isRunning: isUnlocking } = activity.unlocker
      if (!isUnlocking) {
        const count = activity.unlockerQueueLength
        return count > 0 ? `${queueLabel}: ${count}` : null
      }
      if (active.length === 0) return null
      const next = active.flatMap(game => game.upcoming.map(item => item.unlockAtMs))
      const soonest = next.length > 0 ? `${relativeTime(Math.min(...next))} · ` : ''
      return `${soonest}${firstGame(active)}`
    }
    const idling = activity.claims.auto_idle?.length ?? 0
    if (activity.isAutoIdleRunning) return `${idlingLabel}: ${idling}`
    const count = activity.autoIdleQueueLength
    return count > 0 ? `${queueLabel}: ${count}` : null
  }

  const minutes = Math.round((today?.idleSecs ?? 0) / 60)
  const hours = minutes / 60
  const stats = [
    {
      label: 'Time idled',
      Icon: ClockIcon,
      value:
        minutes > 0
          ? new Intl.NumberFormat(i18n.language, {
              style: 'unit',
              unit: hours < 1 ? 'minute' : 'hour',
              maximumFractionDigits: hours < 10 ? 1 : 0,
            }).format(hours < 1 ? minutes : hours)
          : null,
    },
    { label: 'Cards dropped', Icon: CardFarmingIcon, value: today?.cards },
    { label: 'Achievements unlocked', Icon: AchievementUnlockerIcon, value: today?.achievements },
    { label: 'Free games claimed', Icon: FreeGamesIcon, value: today?.freeGames },
  ].filter(stat => stat.value)
  const todayLabel = new Intl.RelativeTimeFormat(i18n.language, { numeric: 'auto' }).format(
    0,
    'day',
  )

  return (
    <article className='flex flex-col gap-2 rounded-2xl border border-border bg-surface p-4'>
      <div className='flex items-center gap-3'>
        <Avatar size='md'>
          {summary?.avatarUrl ? <Avatar.Image alt='' src={summary.avatarUrl} /> : null}
          <Avatar.Fallback>{name.trim().charAt(0).toUpperCase() || '?'}</Avatar.Fallback>
        </Avatar>
        <div className='flex min-w-0 flex-1 flex-col'>
          <span className='flex min-w-0 items-center gap-2'>
            <span className='truncate font-semibold text-foreground' title={name}>
              {name}
            </span>
            {requiredTier && <TierBadge className='shrink-0' tier={requiredTier} />}
          </span>
          <span className={cn('truncate text-xs', status.className)}>{status.text}</span>
        </div>
        {!isActive && !reauthReason && (
          <Button
            isIconOnly
            aria-label={`Switch to ${name}`}
            size='sm'
            variant='ghost'
            onPress={onSwitch}
          >
            <ExchangeIcon fontSize={17} />
          </Button>
        )}
      </div>

      {reauthReason ? (
        <Button className='my-2 self-start' size='sm' onPress={onReauth}>
          {t(
            reauthReason === 'sessionEnded'
              ? 'dashboard.sidebar.accountSwitcher.reauth.sessionEnded.signInAgain'
              : 'dashboard.sidebar.accountSwitcher.reauth.reconnect',
          )}
        </Button>
      ) : !activity ? (
        <Skeleton className='h-32 rounded-xl' />
      ) : (
        <>
          {ACCOUNT_FEATURES.map(feature => {
            const isFeatureOn = isFeatureRunning(activity, feature)
            return (
              <FeatureRow
                key={feature}
                detail={detailOf(feature)}
                label={t(FEATURE_LABEL_KEYS[feature])}
                action={
                  <Button
                    className='shrink-0'
                    isDisabled={!isFeatureOn && !canStartFeature(activity, feature)}
                    isPending={pendingFeature === feature}
                    size='sm'
                    variant={isFeatureOn ? 'danger-soft' : 'secondary'}
                    onPress={() => (isFeatureOn ? onStop(feature) : onStart(feature))}
                  >
                    {t(isFeatureOn ? 'common.actions.stop' : 'common.actions.start')}
                  </Button>
                }
              />
            )
          })}
          {manualCount > 0 && (
            <FeatureRow
              detail={`${idlingLabel}: ${manualCount}`}
              label={t('dashboard.idling.sections.manual')}
              action={
                <Button
                  className='shrink-0'
                  isPending={pendingFeature === 'manual'}
                  size='sm'
                  variant='danger-soft'
                  onPress={() => onStop('manual')}
                >
                  {t('common.actions.stop')}
                </Button>
              }
            />
          )}
        </>
      )}

      {stats.length > 0 && (
        <div className='mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-3 text-xs text-muted'>
          <span className='first-letter:uppercase'>{todayLabel}</span>
          {stats.map(({ label, Icon, value }) => (
            <span
              key={label}
              aria-label={`${label}: ${value}`}
              className='flex items-center gap-1 text-foreground tabular-nums'
              role='img'
            >
              <Icon aria-hidden className='text-muted' fontSize={14} />
              {value}
            </span>
          ))}
        </div>
      )}
    </article>
  )
}
