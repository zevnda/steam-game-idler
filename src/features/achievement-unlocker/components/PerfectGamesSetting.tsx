import type { PerfectGame, PerfectGamesAction } from '../types'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, ListBox, Select } from '@heroui/react'
import { GameThumbnail } from '@/shared/components/GameThumbnail'
import { SettingsRow } from '@/shared/components/SettingsRow'
import { TierBadge } from '@/shared/components/TierBadge'
import { PlusIcon } from '@/shared/icons'
import { useGamesListStore } from '@/shared/stores/gamesListStore'
import { useProModalStore } from '@/shared/stores/proModalStore'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'
import { invoke } from '@/shared/utils/invoke'
import { hasGamerAccess } from '@/shared/utils/subscriptionAccess'

const ACTIONS: { id: PerfectGamesAction; days?: number }[] = [
  { id: 'off' },
  { id: 'notify' },
  { id: 'now' },
  { id: 'oneDay', days: 1 },
  { id: 'threeDays', days: 3 },
  { id: 'oneWeek', days: 7 },
]

const isFree = (action: PerfectGamesAction) => action === 'off' || action === 'notify'

interface PerfectGamesSettingProps {
  value: PerfectGamesAction
  onChange: (value: PerfectGamesAction) => Promise<boolean>
}

// What to do when a finished game gets new achievements, with the games that did listed underneath.
// Being told is free, having them unlocked is Gamer-tier: those options stay pickable without it and
// open the upsell, like AutoIdleSettingsTab's "Rotate games".
export const PerfectGamesSetting = ({ value, onChange }: PerfectGamesSettingProps) => {
  const { t, i18n } = useTranslation()
  const account = useSessionStore(state => state.account)
  const subscriptionTier = useSubscriptionStore(state => state.subscriptionTier)
  const canUnlock = hasGamerAccess(subscriptionTier)
  const openProModalWithTier = useProModalStore(state => state.openWithTier)
  const ownedGames = useGamesListStore(state => state.games)
  const [games, setGames] = useState<PerfectGame[]>([])

  useEffect(() => {
    if (!account) return
    let isCancelled = false
    invoke<PerfectGame[]>('get_perfect_games', { account })
      .then(result => {
        if (!isCancelled) setGames(result)
      })
      .catch(error => {
        console.error('Error in (get_perfect_games):', error)
      })
    return () => {
      isCancelled = true
    }
  }, [account])

  const label = ({ id, days }: (typeof ACTIONS)[number]) => {
    if (id === 'off') return t('dashboard.autoIdle.settings.rotation.never')
    if (id === 'notify') return t('dashboard.achievementUnlocker.settings.perfectGames.notify')
    if (!days) return t('dashboard.achievementUnlocker.settings.perfectGames.now')
    const wait = new Intl.NumberFormat(i18n.language, {
      style: 'unit',
      unit: days === 7 ? 'week' : 'day',
      unitDisplay: 'long',
    }).format(days === 7 ? 1 : days)
    return t('dashboard.achievementUnlocker.settings.perfectGames.after', { wait })
  }

  const queue = async (game: PerfectGame) => {
    try {
      await invoke('add_to_achievement_unlocker_queue', {
        account,
        game: { appId: game.appId, name: game.name },
      })
      setGames(prev => prev.map(g => (g.appId === game.appId ? { ...g, queued: true } : g)))
    } catch (error) {
      console.error('Error in (add_to_achievement_unlocker_queue):', error)
    }
  }

  return (
    <>
      <SettingsRow
        description={t('dashboard.achievementUnlocker.settings.perfectGames.description')}
        showDivider={false}
        title={t('dashboard.achievementUnlocker.settings.perfectGames.title')}
      >
        <Select.Root
          aria-label={t('dashboard.achievementUnlocker.settings.perfectGames.title')}
          className='w-56 shrink-0'
          selectedKey={value}
          onSelectionChange={key => {
            const next = key as PerfectGamesAction
            if (next === value) return
            if (!isFree(next) && !canUnlock) {
              openProModalWithTier('gamer')
              return
            }
            onChange(next)
          }}
        >
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            {/* `dependencies`: see GeneralSettingsTab's online status list */}
            <ListBox dependencies={[i18n.language, canUnlock]} items={ACTIONS}>
              {item => (
                <ListBox.Item id={item.id} textValue={label(item)}>
                  <span className='flex items-center gap-2'>
                    {label(item)}
                    {!isFree(item.id) && !canUnlock && <TierBadge tier='gamer' />}
                  </span>
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              )}
            </ListBox>
          </Select.Popover>
        </Select.Root>
      </SettingsRow>

      {value !== 'off' && games.length > 0 && (
        <ul className='flex max-h-64 flex-col gap-2 overflow-y-auto'>
          {games.map(game => {
            const owned = ownedGames.find(item => item.appId === game.appId)
            return (
              <li
                key={game.appId}
                className='flex items-center gap-3 rounded-xl bg-surface p-2 pr-3'
              >
                <div className='w-20 shrink-0'>
                  <GameThumbnail appId={game.appId} name={game.name} />
                </div>
                <span
                  className='min-w-0 flex-1 truncate text-sm font-semibold text-foreground'
                  title={game.name}
                >
                  {game.name}
                </span>
                {owned?.achievementsTotal ? (
                  <span className='text-xs text-muted tabular-nums'>
                    {owned.achievementsUnlocked}/{owned.achievementsTotal}
                  </span>
                ) : null}
                <Button
                  isIconOnly
                  aria-label={`Add ${game.name} to the queue`}
                  isDisabled={game.queued}
                  size='sm'
                  variant='secondary'
                  onPress={() => queue(game)}
                >
                  <PlusIcon fontSize={16} />
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
