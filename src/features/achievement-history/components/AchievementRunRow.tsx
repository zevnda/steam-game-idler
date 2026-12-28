import type { AchievementDto } from '@/features/achievement-manager/types'
import type { AchievementRun } from '../types'
import { useTranslation } from 'react-i18next'
import { TbArrowBackUp, TbChevronRight } from 'react-icons/tb'
import { Button, cn, Spinner, Typography } from '@heroui/react'
import Image from 'next/image'
import { GameThumbnail } from '@/shared/components/GameThumbnail'
import { useGamesListStore } from '@/shared/stores/gamesListStore'
import { achievementIconUrl } from '@/shared/utils/achievementIconUrl'

interface AchievementRunRowProps {
  run: AchievementRun
  // Undefined until this game's achievements have loaded.
  achievements: Map<string, AchievementDto> | undefined
  isOpen: boolean
  isUndoing: boolean
  canUndo: (achievementId: string) => boolean
  onToggle: () => void
  onUndo: (achievementId: string) => void
  onUndoAll: () => void
}

export const AchievementRunRow = ({
  run,
  achievements,
  isOpen,
  isUndoing,
  canUndo,
  onToggle,
  onUndo,
  onUndoAll,
}: AchievementRunRowProps) => {
  const { t, i18n } = useTranslation()
  const name = useGamesListStore(
    state => state.games.find(game => game.appId === run.appId)?.name ?? String(run.appId),
  )
  const time = new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit' })
  const first = run.changes[0].atMs
  const last = run.changes[run.changes.length - 1].atMs
  const isAnyUndoable = run.changes.some(change => canUndo(change.id))
  const summary = t(
    run.unlocked
      ? 'dashboard.achievements.toasts.bulkUnlocked'
      : 'dashboard.achievements.toasts.bulkLocked',
    { count: run.changes.length },
  )

  return (
    <div className='rounded-xl border border-border bg-surface'>
      <div className='flex items-center gap-3 p-2 pr-3'>
        <button
          aria-expanded={isOpen}
          className='flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-focus'
          type='button'
          onClick={onToggle}
        >
          <TbChevronRight
            aria-hidden
            className={cn('shrink-0 text-muted duration-150', isOpen && 'rotate-90')}
            fontSize={16}
          />
          <span className='w-24 shrink-0'>
            <GameThumbnail appId={run.appId} name={name} />
          </span>
          <span className='flex min-w-0 flex-1 flex-col gap-0.5'>
            <span className='truncate text-sm font-semibold text-foreground' title={name}>
              {name}
            </span>
            <span className='text-xs text-muted'>{summary}</span>
            <span className='text-xs text-muted tabular-nums'>
              {/* `formatRange` adds the dates itself when a run went past midnight */}
              {time.formatRange(first, last)}
              {run.source === 'unlocker' && ` · ${t('dashboard.sidebar.nav.achievementUnlocker')}`}
            </span>
          </span>
        </button>
        {isAnyUndoable ? (
          <Button
            className='shrink-0'
            isPending={isUndoing}
            size='sm'
            variant='secondary'
            onPress={run.changes.length === 1 ? () => onUndo(run.changes[0].id) : onUndoAll}
          >
            <TbArrowBackUp fontSize={15} />
            {run.changes.length === 1
              ? t('dashboard.games.hidden.undo')
              : t('dashboard.achievements.history.undoAll')}
          </Button>
        ) : (
          <span className='shrink-0 text-xs text-muted'>
            {t('dashboard.achievements.history.undone')}
          </span>
        )}
      </div>

      {isOpen &&
        (achievements ? (
          <ul className='mx-3 flex flex-col border-t border-border py-1'>
            {run.changes.map(change => {
              const achievement = achievements.get(change.id)
              const icon = run.unlocked ? achievement?.iconNormal : achievement?.iconLocked
              return (
                <li key={change.id} className='flex min-h-11 items-center gap-3 py-1'>
                  {icon && (
                    <Image
                      alt=''
                      className='shrink-0 rounded-md'
                      height={32}
                      src={achievementIconUrl(run.appId, icon)}
                      width={32}
                    />
                  )}
                  <Typography className='min-w-0 flex-1' type='body-sm'>
                    {achievement?.name || change.id}
                  </Typography>
                  <span className='shrink-0 text-xs text-muted tabular-nums'>
                    {time.format(change.atMs)}
                  </span>
                  {run.changes.length > 1 &&
                    (canUndo(change.id) ? (
                      <Button
                        className='min-w-20 shrink-0'
                        isDisabled={isUndoing}
                        size='sm'
                        variant='ghost'
                        onPress={() => onUndo(change.id)}
                      >
                        {t('dashboard.games.hidden.undo')}
                      </Button>
                    ) : (
                      <span className='min-w-20 shrink-0 text-center text-xs text-muted'>
                        {t('dashboard.achievements.history.undone')}
                      </span>
                    ))}
                </li>
              )
            })}
          </ul>
        ) : (
          <div className='flex justify-center border-t border-border py-3'>
            <Spinner size='sm' />
          </div>
        ))}
    </div>
  )
}
