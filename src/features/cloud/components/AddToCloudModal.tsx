import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { moveToCloud, signInAgain } from '../move'
import { cloudErrorText, refreshCloudMembership } from '../utils'
import { CloudShade, SmallCloudSky } from './CloudSky'
import { Button, cn, Modal } from '@heroui/react'
import CredentialsForm from '@/features/agent-sign-in/components/CredentialsForm'
import GuardCodeForm from '@/features/agent-sign-in/components/GuardCodeForm'
import QrSignInPanel from '@/features/agent-sign-in/components/QrSignInPanel'
import { useAgentQrSignIn } from '@/features/agent-sign-in/hooks/useAgentQrSignIn'
import { useAgentSignIn } from '@/features/agent-sign-in/hooks/useAgentSignIn'
import { ModalDragRegion } from '@/shared/components/ModalDragRegion'
import { useCloudStore } from '@/shared/stores/cloudStore'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'
import { logFrontendError } from '@/shared/utils/frontendLogging'
import { invoke } from '@/shared/utils/invoke'

interface AddToCloudProps {
  name: string
  onClose: () => void
}

type Step = 'signIn' | 'adding' | 'done' | 'failed'

const AddToCloudBody = ({ name, onClose }: AddToCloudProps) => {
  const { t } = useTranslation()
  const account = useSessionStore(state => state.account)
  const [step, setStep] = useState<Step>('signIn')
  const [hasPassword, setHasPassword] = useState(false)
  const [problem, setProblem] = useState('')

  const add = useCallback(
    async (sessionKey: string) => {
      if (!account) return
      setStep('adding')
      try {
        const isThere = useCloudStore.getState().running[getAccountKey(account)]
        const take = isThere ? signInAgain : moveToCloud
        await take(account, () => invoke('add_to_cloud', { account, sessionKey }))
        setStep('done')
        void refreshCloudMembership(account)
      } catch (error) {
        const code = String(error)
        logFrontendError('cloud', "adding the account didn't work", { error: code })
        setProblem(cloudErrorText(code, name) ?? t('common.errors.generic', { code }))
        setStep('failed')
      }
    },
    [account, name, t],
  )

  const agent = useAgentSignIn(add)
  const qr = useAgentQrSignIn(add)

  useEffect(() => {
    qr.start()
    return () => {
      qr.cancel()
      agent.cancel()
    }
    // Both live as long as the window
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (account?.mode !== 'agent') return null

  // The sign-in only works once, so this starts with a new one
  const tryAgain = () => {
    setStep('signIn')
    void qr.start()
  }

  const signIn =
    agent.phase.kind === 'guardCode' ? (
      <GuardCodeForm
        detail={agent.phase.detail}
        guardType={agent.phase.guardType}
        isIncorrect={agent.phase.isIncorrect}
        isSubmitting={agent.phase.isSubmitting}
        onCancel={agent.cancel}
        onSubmit={agent.submitGuardCode}
      />
    ) : (
      <>
        <h2 className='text-center text-xl font-bold text-foreground'>Take {name} to the Cloud</h2>
        <p className='mt-1.5 mb-5 text-center text-sm text-balance text-muted'>
          Cloud gets its own sign-in, so you can end it at any time without signing out this PC.
          Your password never reaches us.
        </p>
        {hasPassword ? (
          <CredentialsForm
            errorCode={agent.errorCode}
            isSubmitting={agent.phase.kind === 'submitting'}
            username={account.username}
            onSubmit={agent.signIn}
          />
        ) : (
          <QrSignInPanel
            hideLabel
            errorCode={qr.errorCode}
            phase={qr.phase}
            onNewCode={qr.requestNewCode}
            onRetry={qr.start}
          />
        )}
        <button
          className='mx-auto mt-4 block cursor-pointer rounded text-sm font-semibold text-[#5fb3fa] outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-focus'
          type='button'
          onClick={() => setHasPassword(!hasPassword)}
        >
          {hasPassword ? 'Scan a code instead' : 'Use your password instead'}
        </button>
      </>
    )

  return (
    <>
      <CloudShade />
      <SmallCloudSky
        className={cn(
          'transition-[height] duration-700 ease-in-out',
          step === 'signIn' || step === 'failed' ? 'h-32' : 'h-52 [--middle:17rem]',
        )}
        isRising={step === 'adding'}
      />
      {(step === 'signIn' || step === 'failed') && <Modal.CloseTrigger />}
      <div className='p-6'>
        {step === 'signIn' ? (
          signIn
        ) : step === 'failed' ? (
          <div className='text-center' role='alert'>
            <h2 className='text-xl font-bold text-foreground'>That didn&apos;t work</h2>
            <p className='mt-1.5 text-sm text-balance text-muted'>{problem}</p>
            <div className='mt-5 flex justify-center gap-2'>
              <Button variant='secondary' onPress={onClose}>
                {t('common.actions.close')}
              </Button>
              <Button className='cloud-button' onPress={tryAgain}>
                {t('common.actions.tryAgain')}
              </Button>
            </div>
          </div>
        ) : (
          <div className='text-center' role='status'>
            <h2 className='text-xl font-bold text-foreground'>
              {step === 'adding' ? `Taking ${name} up...` : `${name} is in the Cloud!`}
            </h2>
            <p className='mt-1.5 text-sm text-muted'>
              {step === 'adding'
                ? 'Signing in to Steam. This only takes a few seconds.'
                : 'Start a game, and it keeps running with your PC off.'}
            </p>
            {/* Makes its own room at the end, and slowly, so the window doesn't jump */}
            <div
              className={cn(
                'grid transition-[grid-template-rows] duration-500 ease-in-out',
                step === 'adding' ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]',
              )}
            >
              <div className={cn('min-h-0 overflow-hidden', step === 'adding' && 'invisible')}>
                <Button className='cloud-button mt-5' onPress={onClose}>
                  Let&apos;s go
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  )
}

// A second Steam sign-in for the active account, made here and handed to the Cloud. The body is only
// mounted while it's open, so every opening starts with a new code.
export const AddToCloudModal = ({
  isOpen,
  name,
  onClose,
}: AddToCloudProps & { isOpen: boolean }) => (
  <Modal isOpen={isOpen} onOpenChange={open => !open && onClose()}>
    {/* Only its own buttons close it: once it's signing in there's nothing to go back to */}
    <Modal.Backdrop isKeyboardDismissDisabled className='no-scrollbar-flash' isDismissable={false}>
      <ModalDragRegion />
      <Modal.Container className='sm:py-4' scroll='outside'>
        <Modal.Dialog className='max-w-md overflow-hidden p-0'>
          {isOpen ? <AddToCloudBody name={name} onClose={onClose} /> : null}
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  </Modal>
)
