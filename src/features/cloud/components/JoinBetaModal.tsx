import type { ReactNode } from 'react'
import type { CloudAnswers } from '../types'
import { useRef, useState } from 'react'
import {
  Button,
  cn,
  Input,
  ListBox,
  Modal,
  Radio,
  RadioGroup,
  Select,
  Spinner,
} from '@heroui/react'
import { ModalDragRegion } from '@/shared/components/ModalDragRegion'
import { CloudIcon } from '@/shared/icons'

const USES = [
  'Idling',
  'Card farming',
  'Achievement Unlocker',
  'Automatic Idler',
  'Free games',
  'Selling cards',
  'Badges and gems',
  'Feature notifications',
  'Controlling SGI from my phone',
]
const HOURS = ['A few hours', '6 to 12 hours', '24/7']
const ACCOUNTS = ['1', '2-3', '4-5', 'More']
const PRICES = ['$5', '$7', '$9', '$12', '$15+', '$0']

interface RowProps {
  title: string
  hint: string
  isMissing?: boolean
  missingHint?: string
  children: ReactNode
}

const Row = ({
  title,
  hint,
  isMissing = false,
  missingHint = 'Please pick one',
  children,
}: RowProps) => (
  <div
    data-missing={isMissing || undefined}
    className='flex min-h-16 flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-separator py-3 first:border-t-0'
  >
    <div>
      <p className='text-sm font-semibold'>{title}</p>
      <p className={cn('text-xs', isMissing ? 'font-semibold text-danger' : 'text-muted')}>
        {isMissing ? missingHint : hint}
      </p>
    </div>
    {children}
  </div>
)

interface SegmentsProps {
  label: string
  options: string[]
  value: string
  onChange: (value: string) => void
}

const Segments = ({ label, options, value, onChange }: SegmentsProps) => (
  <RadioGroup
    aria-label={label}
    className='flex flex-row gap-0 rounded-xl bg-surface-secondary p-1'
    orientation='horizontal'
    value={value || null}
    onChange={onChange}
  >
    {options.map(option => (
      <Radio key={option} className='m-0' value={option}>
        <Radio.Content className='flex h-8 cursor-pointer items-center rounded-lg px-3 text-[13px] font-semibold text-muted outline-none transition-colors hover:text-foreground data-focus-visible:ring-2 data-focus-visible:ring-focus data-selected:bg-surface-tertiary data-selected:text-foreground'>
          {option}
        </Radio.Content>
      </Radio>
    ))}
  </RadioGroup>
)

interface JoinBetaModalProps {
  isOpen: boolean
  isBusy: boolean
  onClose: () => void
  // They joined on another PC already, so there's nothing to answer
  onConnect: () => void
  onJoin: (answers: CloudAnswers, email: string) => void
}

// Only for the beta, so it isn't translated: it's gone again before a translation would be done.
export const JoinBetaModal = ({
  isOpen,
  isBusy,
  onClose,
  onConnect,
  onJoin,
}: JoinBetaModalProps) => {
  const [answers, setAnswers] = useState<CloudAnswers>({
    uses: [],
    hours: '',
    accounts: '',
    price: '',
  })
  const [email, setEmail] = useState('')
  const questions = useRef<HTMLDivElement>(null)
  // Only after pressing Join, so nobody is told off before they started
  const [showMissing, setShowMissing] = useState(false)

  const isEmailFine = !email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const isMissing = (answer: keyof CloudAnswers) => showMissing && answers[answer].length === 0

  const join = () => {
    if (Object.values(answers).some(answer => answer.length === 0) || !isEmailFine) {
      setShowMissing(true)
      // Once they're marked
      requestAnimationFrame(() =>
        questions.current
          ?.querySelector('[data-missing]')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      )
      return
    }
    onJoin(answers, email)
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={open => !open && onClose()}>
      <Modal.Backdrop isDismissable={!isBusy} isKeyboardDismissDisabled={isBusy}>
        <ModalDragRegion />
        <Modal.Container size='lg'>
          {/* Only the questions scroll, so the button is in reach in the smallest window too */}
          <Modal.Dialog className='flex max-h-[calc(100dvh-5rem)] flex-col overflow-hidden p-0 sm:max-w-160'>
            {!isBusy && <Modal.CloseTrigger />}
            <header className='shrink-0 px-7 pt-7 pb-4'>
              <Modal.Heading className='text-xl font-extrabold tracking-tight'>
                Join the beta
              </Modal.Heading>
              <p className='mt-1.5 text-sm text-muted'>
                Please answer a few quick questions to help shape Cloud. They don&apos;t affect who
                gets in, so be honest!
              </p>
            </header>
            <div
              ref={questions}
              className={cn(
                'min-h-0 flex-1 overflow-y-auto px-7 transition-opacity',
                isBusy && 'opacity-50',
              )}
              inert={isBusy}
            >
              <div className='flex gap-3 rounded-2xl bg-[#1b2c41] p-4 text-sm text-white'>
                <CloudIcon className='mt-0.5 shrink-0 text-[#7cc6ff]' fontSize={20} />
                <p>
                  <b className='block'>It&apos;s early, so not everything is in yet</b>
                  <span className='text-white/75'>
                    The beta starts with idling, card farming and achievement unlocker, for one
                    Steam account. More features will be added over time.
                  </span>
                </p>
              </div>
              <div className='mt-3'>
                <Row
                  hint='Pick as many as you like'
                  isMissing={isMissing('uses')}
                  title="What you'd use it for"
                >
                  <Select.Root
                    aria-label="What you'd use it for"
                    className='w-72'
                    placeholder='Choose'
                    selectionMode='multiple'
                    value={answers.uses}
                    onChange={uses => setAnswers({ ...answers, uses: uses.map(String) })}
                  >
                    <Select.Trigger>
                      <Select.Value className='truncate'>
                        {/* More than two names don't fit */}
                        {({ defaultChildren }) =>
                          answers.uses.length > 2
                            ? `${answers.uses.length} selected`
                            : defaultChildren
                        }
                      </Select.Value>
                      <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                      <ListBox selectionMode='multiple'>
                        {USES.map(use => (
                          <ListBox.Item key={use} id={use} textValue={use}>
                            {use}
                            <ListBox.ItemIndicator />
                          </ListBox.Item>
                        ))}
                      </ListBox>
                    </Select.Popover>
                  </Select.Root>
                </Row>
                <Row
                  hint='On a normal day'
                  isMissing={isMissing('hours')}
                  title="How long you'd run it"
                >
                  <Segments
                    label="How long you'd run it"
                    options={HOURS}
                    value={answers.hours}
                    onChange={hours => setAnswers({ ...answers, hours })}
                  />
                </Row>
                <Row
                  hint="How many you'd use once it's finished"
                  isMissing={isMissing('accounts')}
                  title='Steam accounts'
                >
                  <Segments
                    label='Steam accounts'
                    options={ACCOUNTS}
                    value={answers.accounts}
                    onChange={accounts => setAnswers({ ...answers, accounts })}
                  />
                </Row>
                <Row
                  hint='US dollars, with PRO Gamer included'
                  isMissing={isMissing('price')}
                  title="Most you'd pay a month"
                >
                  <Segments
                    label="Most you'd pay a month"
                    options={PRICES}
                    value={answers.price}
                    onChange={price => setAnswers({ ...answers, price })}
                  />
                </Row>
                <Row
                  hint="Optional, to tell you it's your turn"
                  isMissing={showMissing && !isEmailFine}
                  missingHint="That doesn't look right"
                  title='Email'
                >
                  <Input
                    aria-invalid={!isEmailFine}
                    aria-label='Email'
                    className={cn('w-72', showMissing && !isEmailFine && 'ring-1 ring-danger')}
                    maxLength={254}
                    placeholder='you@example.com'
                    type='email'
                    value={email}
                    onChange={event => setEmail(event.target.value)}
                  />
                </Row>
              </div>
            </div>
            {/* Steam has to confirm the account, which can take up to 20 seconds on a bad day */}
            <div className='flex shrink-0 items-center justify-between gap-4 border-t border-separator px-7 py-4'>
              <p className='text-sm text-muted'>
                Already joined on another PC?{' '}
                <button
                  className='cursor-pointer font-semibold text-accent hover:underline disabled:opacity-50'
                  disabled={isBusy}
                  type='button'
                  onClick={onConnect}
                >
                  Connect this one
                </button>
              </p>
              <Button className='cloud-button shrink-0' isPending={isBusy} onPress={join}>
                {isBusy ? <Spinner color='current' size='sm' /> : <CloudIcon fontSize={18} />}
                {isBusy ? 'Joining...' : 'Join the beta'}
              </Button>
            </div>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}
