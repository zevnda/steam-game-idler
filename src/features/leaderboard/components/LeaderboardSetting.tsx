import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMembership } from '../hooks/useMembership'
import { AlertDialog, Button } from '@heroui/react'
import { SettingsRow } from '@/shared/components/SettingsRow'

// Joining and leaving, behind the gear on the leaderboard.
export const LeaderboardSetting = () => {
  const { t } = useTranslation()
  const { id, canJoin, isBusy, join, leave } = useMembership()
  const [isLeaving, setIsLeaving] = useState(false)

  return (
    <SettingsRow
      description={t(
        canJoin ? 'dashboard.leaderboard.settingText' : 'dashboard.leaderboard.agentOnly',
      )}
      showDivider={false}
      title={t('dashboard.leaderboard.title')}
    >
      {id ? (
        <Button size='sm' variant='danger-soft' onPress={() => setIsLeaving(true)}>
          {t('dashboard.leaderboard.leave')}
        </Button>
      ) : (
        <Button
          isDisabled={!canJoin || id === undefined}
          isPending={isBusy}
          size='sm'
          variant='secondary'
          onPress={join}
        >
          {t('dashboard.leaderboard.join')}
        </Button>
      )}
      <AlertDialog isOpen={isLeaving} onOpenChange={setIsLeaving}>
        <AlertDialog.Backdrop>
          <AlertDialog.Container size='sm'>
            <AlertDialog.Dialog>
              <AlertDialog.Header>
                <AlertDialog.Heading>{t('dashboard.leaderboard.leave')}</AlertDialog.Heading>
              </AlertDialog.Header>
              <AlertDialog.Body>{t('dashboard.leaderboard.leaveText')}</AlertDialog.Body>
              <AlertDialog.Footer>
                <Button isDisabled={isBusy} slot='close' variant='tertiary'>
                  {t('common.actions.cancel')}
                </Button>
                <Button
                  isPending={isBusy}
                  variant='danger'
                  onPress={async () => {
                    if (await leave()) setIsLeaving(false)
                  }}
                >
                  {t('dashboard.leaderboard.leave')}
                </Button>
              </AlertDialog.Footer>
            </AlertDialog.Dialog>
          </AlertDialog.Container>
        </AlertDialog.Backdrop>
      </AlertDialog>
    </SettingsRow>
  )
}
