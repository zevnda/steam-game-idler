import { useEffect, useState } from 'react'
import { cloudStartBy, formatCloudDeadline } from '../utils'
import { CloudShade, SmallCloudSky } from './CloudSky'
import { AlertDialog, Button } from '@heroui/react'
import { useRouter } from 'next/router'
import { useAccountSummaryStore } from '@/shared/stores/accountSummaryStore'
import { useCloudStore } from '@/shared/stores/cloudStore'
import { useSearchStore } from '@/shared/stores/searchStore'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { logFrontendInfo } from '@/shared/utils/frontendLogging'
import { sendNativeNotification } from '@/shared/utils/nativeNotification'
import { navigateWithPageTransition } from '@/shared/utils/pageTransition'

const SEEN_KEY = 'cloudAcceptedSeen'

// The deadline tells one time of being let in from the next, for somebody who missed their first
const seenId = (accountKey: string, startBy: number) => `${accountKey}:${startBy}`

// Tells somebody they're in, wherever they are in the app. They only have a few days to start, so it
// stays until a button is pressed. Mounted in DashboardShell.
export const CloudAcceptedDialog = () => {
  const router = useRouter()
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN_KEY))
  const accounts = useSessionStore(state => state.accounts)
  const entries = useCloudStore(state => state.entries)
  const summaries = useAccountSummaryStore(state => state.summaries)

  const accountKey = Object.keys(accounts).find(key => {
    const startBy = cloudStartBy(entries[key])
    return startBy !== null && seenId(key, startBy) !== seen
  })
  const startBy = accountKey ? cloudStartBy(entries[accountKey]) : null
  const id = accountKey && startBy ? seenId(accountKey, startBy) : null

  useEffect(() => {
    if (!id) return
    logFrontendInfo('CloudAcceptedDialog', 'let in to the beta')
    // As well as the dialog, which nobody sees while SGI is in the tray or behind a game
    if (document.hidden || !document.hasFocus()) {
      void sendNativeNotification(
        "You're in the Cloud beta!",
        'Open Steam Game Idler to set it up.',
        '/dashboard/cloud',
      )
    }
  }, [id])

  if (!accountKey || !startBy || !id) return null

  const close = () => {
    localStorage.setItem(SEEN_KEY, id)
    setSeen(id)
  }

  const setUp = () => {
    close()
    useCloudStore.getState().setAddingNext(true)
    const { activeAccountKey, switchAccount } = useSessionStore.getState()
    void navigateWithPageTransition(router, '/dashboard/cloud', () => {
      if (activeAccountKey === accountKey) return
      switchAccount(accountKey)
      useSearchStore.getState().clearAllQueries()
    })
  }

  const name = summaries[accountKey]?.personaName

  return (
    <AlertDialog isOpen>
      <AlertDialog.Backdrop isKeyboardDismissDisabled isDismissable={false}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className='max-w-120 overflow-hidden p-0'>
            <CloudShade />
            <SmallCloudSky className='h-36' />
            <div className='p-6'>
              <AlertDialog.Heading className='text-xl font-bold'>
                You&apos;re in!
              </AlertDialog.Heading>
              <AlertDialog.Body className='mt-2 mx-0 flex flex-col gap-2 p-0 text-sm text-muted'>
                <p>Your spot in the Cloud beta is ready{name && ` for ${name}`}.</p>
                <p>Set it up by {formatCloudDeadline(startBy)}, or it may go to another person.</p>
              </AlertDialog.Body>
              <AlertDialog.Footer className='mt-6 p-0'>
                <Button variant='secondary' onPress={close}>
                  Later
                </Button>
                <Button className='cloud-button' onPress={setUp}>
                  Set it up
                </Button>
              </AlertDialog.Footer>
            </div>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  )
}
