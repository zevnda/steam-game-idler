import type { RowComponentProps } from 'react-window'
import type { TurnInRequest } from '../../types'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TbDiamond } from 'react-icons/tb'
import { List } from 'react-window'
import { Button, Modal } from '@heroui/react'
import Image from 'next/image'
import { InputField } from '@/shared/components/InputField'
import { ModalDragRegion } from '@/shared/components/ModalDragRegion'
import { formatDuration } from '@/shared/utils/formatDuration'

// A row's own height plus the space under it
const ROW_HEIGHT = 74

// A kind of item that's about to be turned in, or a game to make a pack for
export interface GemCandidate {
  id: string
  appId: number
  name: string
  appName: string
  image: string
  // What one is worth, or costs
  gems: number
  // The copies that may be used, so without locked ones
  assetIds: string[]
}

interface CandidateRowProps {
  candidates: GemCandidate[]
  amountOf: (candidate: GemCandidate) => number
  onAmountChange: (id: string, amount: number) => void
}

const CandidateRow = ({
  ariaAttributes,
  index,
  style,
  candidates,
  amountOf,
  onAmountChange,
}: RowComponentProps<CandidateRowProps>) => {
  const candidate = candidates[index]
  const amount = amountOf(candidate)
  return (
    <div {...ariaAttributes} className='pb-2' style={style}>
      <div className='flex h-full items-center gap-3 rounded-xl border border-border bg-surface p-2 pr-3'>
        <Image
          alt=''
          className='size-12 shrink-0 object-contain'
          height={48}
          src={candidate.image}
          width={48}
        />
        <div className='flex min-w-0 flex-1 flex-col'>
          <span className='truncate text-sm font-semibold' title={candidate.name}>
            {candidate.name}
          </span>
          <span className='truncate text-xs text-muted'>{candidate.appName}</span>
        </div>
        {candidate.assetIds.length > 1 && (
          <InputField
            commitOnChange
            ariaLabel={`How many of ${candidate.name}`}
            className='w-28 shrink-0'
            maxValue={candidate.assetIds.length}
            minValue={0}
            value={amount}
            onCommit={value => onAmountChange(candidate.id, value)}
          />
        )}
        <span className='flex w-20 shrink-0 items-center justify-end gap-1 text-sm font-semibold tabular-nums'>
          <TbDiamond aria-hidden className='text-accent' fontSize={14} />
          {(candidate.gems * amount).toLocaleString()}
        </span>
      </div>
    </div>
  )
}

interface GemReviewModalProps {
  // Also what the button says
  title: string
  secondsPerItem: number
  // The gems there are to spend, for something that costs them
  budget?: number
  // `null` while it's closed
  candidates: GemCandidate[] | null
  onClose: () => void
  onConfirm: (requests: TurnInRequest[]) => void
}

// Always asked before turning items into gems or making packs from them, for one as well as many, since it
// can't be undone: everything it's about, how many of each, and the gems it adds up to.
export const GemReviewModal = ({
  title,
  secondsPerItem,
  budget,
  candidates,
  onClose,
  onConfirm,
}: GemReviewModalProps) => {
  const { t } = useTranslation()
  // By candidate id. All copies unless it's changed.
  const [amounts, setAmounts] = useState<Record<string, number>>({})

  useEffect(() => setAmounts({}), [candidates])

  const amountOf = ({ id, assetIds }: GemCandidate) => amounts[id] ?? assetIds.length
  const requests = (candidates ?? []).flatMap(candidate =>
    candidate.assetIds.slice(0, amountOf(candidate)).map(assetId => ({
      assetId,
      appId: candidate.appId,
      gems: candidate.gems,
    })),
  )
  const total = requests.reduce((sum, { gems }) => sum + gems, 0)
  const isOverBudget = budget !== undefined && total > budget

  return (
    <Modal isOpen={candidates !== null} onOpenChange={open => !open && onClose()}>
      <Modal.Backdrop>
        <ModalDragRegion />
        <Modal.Container scroll='inside' size='lg'>
          <Modal.Dialog>
            <Modal.Header className='flex-col items-start gap-1'>
              <Modal.Heading>{title}</Modal.Heading>
              <p className='text-sm text-muted'>
                {t('dashboard.inventoryManager.gems.warning')}
                {requests.length > 1 && ' '}
                {requests.length > 1 &&
                  t('dashboard.inventoryManager.confirm.duration', {
                    time: formatDuration(requests.length * secondsPerItem),
                  })}
              </p>
              <Modal.CloseTrigger />
            </Modal.Header>
            <Modal.Body className='flex flex-col overflow-hidden'>
              {candidates && (
                <List
                  className='min-h-0'
                  rowComponent={CandidateRow}
                  rowCount={candidates.length}
                  rowHeight={ROW_HEIGHT}
                  rowProps={{
                    candidates,
                    amountOf,
                    onAmountChange: (id, amount) =>
                      setAmounts(previous => ({ ...previous, [id]: amount })),
                  }}
                  // Shrinks to what fits in the window, and scrolls from there. Not `height`, which the
                  // list would believe on its first frame and draw every row for.
                  defaultHeight={600}
                  style={{ flex: `0 1 ${candidates.length * ROW_HEIGHT}px` }}
                />
              )}
            </Modal.Body>
            <Modal.Footer className='flex-wrap items-center justify-between gap-3'>
              <span className='flex items-center gap-1.5 text-lg font-bold tabular-nums'>
                <TbDiamond aria-hidden className='text-accent' fontSize={19} />
                {total.toLocaleString()}
                {isOverBudget && (
                  <span className='text-sm font-semibold text-danger'>
                    {t('dashboard.inventoryManager.boosters.notEnough')}
                  </span>
                )}
              </span>
              <div className='flex gap-2'>
                <Button variant='secondary' onPress={onClose}>
                  {t('common.actions.cancel')}
                </Button>
                <Button
                  isDisabled={requests.length === 0 || isOverBudget}
                  variant='danger'
                  onPress={() => {
                    onConfirm(requests)
                    onClose()
                  }}
                >
                  {title}
                </Button>
              </div>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}
