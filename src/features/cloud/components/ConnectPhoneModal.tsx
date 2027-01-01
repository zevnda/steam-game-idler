import { listen } from '@tauri-apps/api/event'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CloudShade, SmallCloudSky } from './CloudSky'
import { Modal, Skeleton, toast } from '@heroui/react'
import { QRCodeSVG } from 'qrcode.react'
import { ModalDragRegion } from '@/shared/components/ModalDragRegion'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { invoke } from '@/shared/utils/invoke'

const PAGE = 'cloud.steamgameidler.com'

// Matches src-tauri/src/cloud/live.rs's DEVICES_EVENT
export const DEVICES_EVENT = 'cloud-devices-changed'

// How long the code still works. Started anew by its `key` with every code.
const Countdown = ({ seconds }: { seconds: number }) => (
  <svg aria-hidden className='size-5 -rotate-90' viewBox='0 0 20 20'>
    <circle className='stroke-separator' cx='10' cy='10' fill='none' r='8' strokeWidth='3' />
    <circle
      className='cloud-countdown stroke-accent'
      cx='10'
      cy='10'
      fill='none'
      pathLength='1'
      r='8'
      strokeDasharray='1'
      strokeLinecap='round'
      strokeWidth='3'
      style={{ animationDuration: `${seconds}s` }}
    />
  </svg>
)

const ConnectPhoneBody = () => {
  const { t } = useTranslation()
  const account = useSessionStore(state => state.account)
  const [code, setCode] = useState<{ text: string; lasts: number } | null>(null)
  const [isConnected, setIsConnected] = useState(false)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let isCancelled = false
    const makeCode = async () => {
      try {
        const made = await invoke<{ code: string; seconds: number }>('make_cloud_code', { account })
        if (isCancelled) return
        // A bit early, so the one on screen always works
        const lasts = made.seconds - 15
        setCode({ text: made.code, lasts })
        timer = setTimeout(makeCode, lasts * 1000)
      } catch (error) {
        if (!isCancelled) {
          toast.danger(t('common.errors.generic', { code: String(error) }))
        }
      }
    }
    void makeCode()
    const unlisten = listen(DEVICES_EVENT, () => {
      clearTimeout(timer)
      setIsConnected(true)
    })
    return () => {
      isCancelled = true
      clearTimeout(timer)
      unlisten.then(stop => stop())
    }
  }, [account, t])

  return (
    <>
      <CloudShade />
      <SmallCloudSky className='h-32' />
      <Modal.CloseTrigger />
      <div className='p-6 text-center'>
        <h2 className='text-xl font-bold text-foreground'>
          {isConnected ? 'Your phone is connected!' : 'Connect a phone'}
        </h2>
        {isConnected ? (
          <p className='mt-1.5 text-sm text-muted'>
            Tip: add the page to your home screen, and it opens like an app.
          </p>
        ) : (
          <>
            <p className='mt-1.5 text-sm text-balance text-muted'>
              Scan this with your camera, or open <b className='text-foreground'>{PAGE}</b> and type
              the code.
            </p>
            <div className='mt-5 flex justify-center'>
              {code ? (
                <div className='rounded-xl bg-white p-3'>
                  <QRCodeSVG size={150} value={`https://${PAGE}/#${code.text}`} />
                </div>
              ) : (
                <Skeleton className='size-[174px] rounded-xl' />
              )}
            </div>
            <p className='mt-3 flex h-8 items-center justify-center gap-3 font-mono text-2xl font-bold tracking-widest text-foreground'>
              {code && (
                <>
                  {code.text.slice(0, 4)}-{code.text.slice(4)}
                  <Countdown key={code.text} seconds={code.lasts} />
                </>
              )}
            </p>
          </>
        )}
      </div>
    </>
  )
}

// A code for the phone page. A new one is made every time it opens.
export const ConnectPhoneModal = ({
  isOpen,
  onClose,
}: {
  isOpen: boolean
  onClose: () => void
}) => (
  <Modal isOpen={isOpen} onOpenChange={open => !open && onClose()}>
    <Modal.Backdrop className='no-scrollbar-flash'>
      <ModalDragRegion />
      <Modal.Container className='sm:py-4' scroll='outside'>
        <Modal.Dialog className='max-w-md overflow-hidden p-0'>
          {isOpen ? <ConnectPhoneBody /> : null}
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  </Modal>
)
