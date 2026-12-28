import { Trans, useTranslation } from 'react-i18next'
import { Button, cn, Modal } from '@heroui/react'
import { ModalDragRegion } from '@/shared/components/ModalDragRegion'
import { CrownIcon, TrophyIcon } from '@/shared/icons'
import { openExternalLink } from '@/shared/utils/links'

const LegalLink = ({ href, children }: { href: string; children?: React.ReactNode }) => (
  <button
    className='cursor-pointer underline hover:text-foreground'
    type='button'
    onClick={() => openExternalLink(href)}
  >
    {children}
  </button>
)

// Left to right
const STEPS = [
  { place: 2, height: 'h-16', delay: 300 },
  { place: 1, height: 'h-26', delay: 450 },
  { place: 3, height: 'h-11', delay: 150 },
]

interface WelcomeModalProps {
  isOpen: boolean
  isJoining: boolean
  onJoin: () => void
  onDecline: () => void
}

// The first thing somebody sees on the leaderboard, once. It has to be answered: joining makes their
// name and scores public, so that's never decided by closing a window.
export const WelcomeModal = ({ isOpen, isJoining, onJoin, onDecline }: WelcomeModalProps) => {
  const { t } = useTranslation()
  return (
    <Modal isOpen={isOpen}>
      <Modal.Backdrop isDismissable={false} isKeyboardDismissDisabled>
        <ModalDragRegion />
        <Modal.Container size='md'>
          <Modal.Dialog className='overflow-hidden p-0'>
            <div
              aria-hidden
              className='leaderboard-welcome relative flex h-48 items-end justify-center gap-3 overflow-hidden'
            >
              <span className='leaderboard-rays' />
              {STEPS.map(({ place, height, delay }) => (
                <span key={place} className='relative flex w-24 flex-col items-center'>
                  {place === 1 && (
                    <CrownIcon
                      className='leaderboard-crown leaderboard-pop mb-1 text-[#ffc21f]'
                      fontSize={46}
                    />
                  )}
                  <span
                    className={cn(
                      'leaderboard-block flex w-full justify-center rounded-t-xl pt-2 text-xl font-black text-white',
                      height,
                    )}
                    style={{ animationDelay: `${delay}ms` }}
                  >
                    {place}
                  </span>
                </span>
              ))}
            </div>
            <div className='flex flex-col items-center gap-5 px-7 pt-5 pb-6 text-center'>
              <div className='flex flex-col gap-1.5'>
                <Modal.Heading className='text-2xl font-black'>
                  {t('dashboard.leaderboard.welcome')}
                </Modal.Heading>
                <p className='text-sm text-balance text-muted'>
                  {t('dashboard.leaderboard.welcomeText')}
                </p>
              </div>
              <div className='flex w-full flex-col gap-2'>
                <Button fullWidth isPending={isJoining} size='lg' onPress={onJoin}>
                  <TrophyIcon fontSize={18} />
                  {t('dashboard.leaderboard.join')}
                </Button>
                <Button fullWidth isDisabled={isJoining} variant='tertiary' onPress={onDecline}>
                  {t('dashboard.leaderboard.decline')}
                </Button>
              </div>
              <p className='text-xs leading-relaxed text-balance text-muted'>
                <Trans
                  components={{
                    terms: <LegalLink href='https://steamgameidler.com/tos' />,
                    privacy: <LegalLink href='https://steamgameidler.com/privacy' />,
                  }}
                  i18nKey='dashboard.leaderboard.legal'
                />
              </p>
            </div>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}
