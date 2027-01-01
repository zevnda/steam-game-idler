import type { CloudAccount, CloudState } from '../types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { moveToCloud, moveToThisPc, removeFromCloud, stopCloud } from '../move'
import { cloudErrorText } from '../utils'
import { AlertDialog, Avatar, Button, cn, toast } from '@heroui/react'
import { AppTooltip } from '@/shared/components/AppTooltip'
import { CloudOffIcon } from '@/shared/icons'
import { useAccountSummaryStore } from '@/shared/stores/accountSummaryStore'
import { useCloudStore } from '@/shared/stores/cloudStore'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'
import { logFrontendError } from '@/shared/utils/frontendLogging'
import { invoke } from '@/shared/utils/invoke'

const STATUS_TEXT: Record<CloudAccount['status'], string> = {
  starting: 'Starting...',
  running: 'In the cloud',
  signed_out: 'Steam signed out',
  stopped: 'Not in the cloud',
  paused: 'Down for maintenance',
}

type Action = 'start' | 'here' | 'remove'

interface CloudControlsProps {
  cloudAccount: CloudAccount
  isOnline: boolean
  // While the user plays a game themselves
  isPaused: boolean
  onSignIn: () => void
}

// The active account's place in the Cloud
export const CloudControls = ({
  cloudAccount,
  isOnline,
  isPaused,
  onSignIn,
}: CloudControlsProps) => {
  const { t } = useTranslation()
  const account = useSessionStore(state => state.account)
  const summary = useAccountSummaryStore(state =>
    account ? state.summaries[getAccountKey(account)] : undefined,
  )
  // Also when it was started from another device, and this one is still handing over
  const isMoving = useCloudStore(state => Boolean(account && state.moving[getAccountKey(account)]))
  const [busy, setBusy] = useState<Action | null>(null)
  const [isRemoving, setIsRemoving] = useState(false)
  if (!account) return null
  const { status } = cloudAccount
  const isDisabled = busy !== null || !isOnline || isMoving
  const isWaiting = isPaused && isOnline && status === 'running'

  const run = async (action: Action, work: () => Promise<unknown>) => {
    setBusy(action)
    try {
      await work()
    } catch (error) {
      console.error(`Error in (cloud ${action}):`, error)
      logFrontendError('cloud', `${action} didn't work`, { error: String(error) })
      const code = String(error)
      toast.danger(
        cloudErrorText(code, cloudAccount.username) ?? t('common.errors.generic', { code }),
      )
    } finally {
      setBusy(null)
    }
  }

  const start = () =>
    run('start', () =>
      moveToCloud(account, () =>
        invoke<CloudState>('set_cloud_running', { account, running: true }),
      ),
    )

  const remove = async () => {
    setIsRemoving(false)
    await run('remove', () => removeFromCloud(account))
  }

  return (
    <section className='flex shrink-0 flex-wrap items-center gap-4 rounded-2xl bg-surface p-5'>
      <Avatar className='size-12'>
        {summary?.avatarUrl && <Avatar.Image alt='' src={summary.avatarUrl} />}
        <Avatar.Fallback>{cloudAccount.username.charAt(0).toUpperCase()}</Avatar.Fallback>
      </Avatar>
      <div className='min-w-0 flex-1'>
        <h2 className='truncate text-base font-bold'>
          {summary?.personaName ?? cloudAccount.username}
        </h2>
        <p className='flex items-center gap-2 text-sm text-muted' role='status'>
          <span
            className={cn(
              'size-2 rounded-full',
              status === 'running' && isOnline ? 'bg-success' : 'bg-muted',
              isWaiting && 'bg-warning',
              status === 'signed_out' && 'bg-danger',
            )}
          />
          {isOnline ? STATUS_TEXT[status] : 'Connecting...'}
          {isWaiting && ', paused while you play'}
        </p>
      </div>
      <div className='flex flex-wrap gap-2'>
        {status === 'signed_out' && (
          <Button className='cloud-button' isDisabled={isDisabled} onPress={onSignIn}>
            Sign in again
          </Button>
        )}
        {status === 'stopped' ? (
          <Button
            className='cloud-button'
            isDisabled={isDisabled}
            isPending={busy === 'start'}
            onPress={start}
          >
            Run in the cloud
          </Button>
        ) : (
          <Button
            isDisabled={isDisabled}
            isPending={busy === 'here'}
            variant='secondary'
            // Without a running Cloud there's nothing to carry on here. Also during maintenance, or the
            // account couldn't run anywhere until it's over.
            onPress={() =>
              run('here', () => (status === 'running' ? moveToThisPc(account) : stopCloud(account)))
            }
          >
            Run on this PC
          </Button>
        )}
        <AppTooltip.Root delay={300}>
          <Button
            isIconOnly
            aria-label='Remove from the Cloud'
            isDisabled={isDisabled}
            isPending={busy === 'remove'}
            variant='danger-soft'
            onPress={() => setIsRemoving(true)}
          >
            <CloudOffIcon fontSize={20} />
          </Button>
          <AppTooltip.Content>Remove from the Cloud</AppTooltip.Content>
        </AppTooltip.Root>
      </div>

      <AlertDialog isOpen={isRemoving} onOpenChange={setIsRemoving}>
        <AlertDialog.Backdrop>
          <AlertDialog.Container>
            <AlertDialog.Dialog className='max-w-md'>
              <AlertDialog.Header>
                <AlertDialog.Heading>Remove it from the Cloud?</AlertDialog.Heading>
              </AlertDialog.Header>
              <AlertDialog.Body className='text-sm text-muted'>
                Everything it runs there stops, and its Steam sign-in is deleted from our server.
                You can add it again at any time.
              </AlertDialog.Body>
              <AlertDialog.Footer>
                <Button variant='secondary' onPress={() => setIsRemoving(false)}>
                  {t('common.actions.cancel')}
                </Button>
                <Button variant='danger' onPress={remove}>
                  Remove
                </Button>
              </AlertDialog.Footer>
            </AlertDialog.Dialog>
          </AlertDialog.Container>
        </AlertDialog.Backdrop>
      </AlertDialog>
    </section>
  )
}
