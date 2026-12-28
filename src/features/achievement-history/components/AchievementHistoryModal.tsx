import type { AchievementRun } from '../types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAchievementHistory } from '../hooks/useAchievementHistory'
import { AchievementRunRow } from './AchievementRunRow'
import { Alert, AlertDialog, Button, EmptyState, Modal, Skeleton, Typography } from '@heroui/react'
import { errorMessageKey } from '@/features/achievement-manager/utils/errorMessageKey'
import { ModalDragRegion } from '@/shared/components/ModalDragRegion'
import { HistoryIcon } from '@/shared/icons'

// Unlocking a whole library makes a run for every game.
const RUNS_PER_PAGE = 50

interface AchievementHistoryModalProps {
  isOpen: boolean
  // Only this game's changes. Every game's without it.
  appId?: number
  onOpenChange: (open: boolean) => void
  onUndone?: () => void
}

const startOfDay = (ms: number) => new Date(ms).setHours(0, 0, 0, 0)

const useDayLabel = () => {
  const { i18n } = useTranslation()
  return (dayMs: number) => {
    const daysAgo = Math.round((startOfDay(Date.now()) - dayMs) / 86_400_000)
    if (daysAgo > 1) {
      return new Intl.DateTimeFormat(i18n.language, { dateStyle: 'full' }).format(dayMs)
    }
    const label = new Intl.RelativeTimeFormat(i18n.language, { numeric: 'auto' }).format(
      -daysAgo,
      'day',
    )
    return label.charAt(0).toLocaleUpperCase(i18n.language) + label.slice(1)
  }
}

// By when a run ended, so an overnight one is under the morning it finished.
const groupByDay = (runs: AchievementRun[]) => {
  const days = new Map<number, AchievementRun[]>()
  for (const run of runs) {
    const day = startOfDay(run.changes[run.changes.length - 1].atMs)
    days.set(day, [...(days.get(day) ?? []), run])
  }
  return [...days]
}

const AchievementHistoryBody = ({
  appId,
  onUndone,
}: Pick<AchievementHistoryModalProps, 'appId' | 'onUndone'>) => {
  const { t } = useTranslation()
  const dayLabel = useDayLabel()
  const { runs, errorCode, achievements, undoingRunId, load, loadAchievements, undo, canUndo } =
    useAchievementHistory(appId, onUndone)
  const [openRunIds, setOpenRunIds] = useState<Set<string>>(new Set())
  const [shownCount, setShownCount] = useState(RUNS_PER_PAGE)
  const [confirmRun, setConfirmRun] = useState<AchievementRun | null>(null)

  const toggle = (run: AchievementRun) => {
    setOpenRunIds(prev => {
      const next = new Set(prev)
      if (!next.delete(run.id)) next.add(run.id)
      return next
    })
    loadAchievements(run.appId)
  }

  const undoableIds = (run: AchievementRun) =>
    run.changes.filter(change => canUndo(run, change.id)).map(change => change.id)

  if (errorCode) {
    return (
      <div className='flex flex-col items-center gap-4 py-8'>
        <Alert status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              {t(errorMessageKey(errorCode), { code: errorCode })}
            </Alert.Description>
          </Alert.Content>
        </Alert>
        <Button variant='secondary' onPress={load}>
          {t('common.actions.tryAgain')}
        </Button>
      </div>
    )
  }

  if (!runs) {
    return (
      <div className='flex flex-col gap-2'>
        {[0, 1, 2].map(index => (
          <Skeleton key={index} className='h-16 rounded-xl' />
        ))}
      </div>
    )
  }

  if (runs.length === 0) {
    return (
      <EmptyState className='flex flex-col items-center gap-2 py-12 text-center'>
        <HistoryIcon fontSize={40} />
        <Typography type='h4'>{t('dashboard.achievements.history.empty')}</Typography>
        <Typography color='muted' type='body-sm'>
          {t('dashboard.achievements.history.emptyDescription')}
        </Typography>
      </EmptyState>
    )
  }

  return (
    <>
      <div className='flex flex-col gap-5'>
        {groupByDay(runs.slice(0, shownCount)).map(([day, dayRuns]) => (
          <section key={day} className='flex flex-col gap-2'>
            <Typography color='muted' type='body-xs' weight='semibold'>
              {dayLabel(day)}
            </Typography>
            {dayRuns.map(run => (
              <AchievementRunRow
                key={run.id}
                achievements={achievements[run.appId]}
                canUndo={achievementId => canUndo(run, achievementId)}
                isOpen={openRunIds.has(run.id)}
                isUndoing={undoingRunId === run.id}
                run={run}
                onToggle={() => toggle(run)}
                onUndo={achievementId => undo(run, [achievementId])}
                onUndoAll={() => setConfirmRun(run)}
              />
            ))}
          </section>
        ))}
        {runs.length > shownCount && (
          <Button
            className='self-center'
            variant='secondary'
            onPress={() => setShownCount(count => count + RUNS_PER_PAGE)}
          >
            {t('common.showMore')}
          </Button>
        )}
      </div>

      <AlertDialog isOpen={confirmRun !== null} onOpenChange={open => !open && setConfirmRun(null)}>
        <AlertDialog.Backdrop>
          <AlertDialog.Container>
            <AlertDialog.Dialog>
              <AlertDialog.Header>
                <AlertDialog.Heading>
                  {t('dashboard.achievements.history.confirmTitle')}
                </AlertDialog.Heading>
              </AlertDialog.Header>
              <AlertDialog.Body>
                {confirmRun?.unlocked
                  ? t('dashboard.achievements.history.confirmLock')
                  : t('dashboard.achievements.history.confirmUnlock')}
              </AlertDialog.Body>
              <AlertDialog.Footer>
                <Button variant='secondary' onPress={() => setConfirmRun(null)}>
                  {t('common.actions.cancel')}
                </Button>
                <Button
                  variant={confirmRun?.unlocked ? 'danger-soft' : 'primary'}
                  onPress={() => {
                    if (confirmRun) undo(confirmRun, undoableIds(confirmRun))
                    setConfirmRun(null)
                  }}
                >
                  {t('dashboard.achievements.history.undoAll')}
                </Button>
              </AlertDialog.Footer>
            </AlertDialog.Dialog>
          </AlertDialog.Container>
        </AlertDialog.Backdrop>
      </AlertDialog>
    </>
  )
}

// Opened from the Achievement Unlocker page (every game) and the Achievement Manager (the open one).
export const AchievementHistoryModal = ({
  isOpen,
  appId,
  onOpenChange,
  onUndone,
}: AchievementHistoryModalProps) => {
  const { t } = useTranslation()

  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Backdrop>
        <ModalDragRegion />
        <Modal.Container scroll='inside' size='lg'>
          <Modal.Dialog className='sm:max-w-2xl'>
            <Modal.Header>
              <Modal.Heading>{t('dashboard.achievements.history.title')}</Modal.Heading>
              <Modal.CloseTrigger />
            </Modal.Header>
            <Modal.Body>
              {/* Its own component so every opening starts by loading the latest */}
              <AchievementHistoryBody appId={appId} onUndone={onUndone} />
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}
