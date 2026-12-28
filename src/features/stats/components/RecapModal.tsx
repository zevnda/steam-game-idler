import type { HistoryTotals } from '../types'
import { useTranslation } from 'react-i18next'
import { useHistoryDetail } from '../hooks/useStats'
import { RecapStory } from './RecapStory'
import { Modal, Spinner } from '@heroui/react'
import { ModalDragRegion } from '@/shared/components/ModalDragRegion'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'
import { hasGamerAccess } from '@/shared/utils/subscriptionAccess'

interface RecapModalProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  year: number
  totals: HistoryTotals
}

const Recap = ({
  year,
  totals,
  onClose,
}: { onClose: () => void } & Omit<RecapModalProps, 'isOpen' | 'onOpenChange'>) => {
  const isGamer = useSubscriptionStore(state => hasGamerAccess(state.subscriptionTier))
  const detail = useHistoryDetail({ year, month: null }, totals, isGamer)
  if (isGamer && !detail) return <Spinner size='lg' />
  return (
    <RecapStory detail={detail} isFree={!isGamer} totals={totals} year={year} onClose={onClose} />
  )
}

// The year to look back on and share. Everyone gets a story, and Gamer gets more cards in it.
export const RecapModal = ({ isOpen, onOpenChange, year, totals }: RecapModalProps) => {
  const { t } = useTranslation()
  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Backdrop>
        <ModalDragRegion />
        <Modal.Container scroll='inside' size='md'>
          <Modal.Dialog className='flex w-auto max-w-none items-center overflow-visible! border-0 bg-transparent p-0 shadow-none'>
            <Modal.Heading className='sr-only'>
              {t('dashboard.stats.recap.title', { year })}
            </Modal.Heading>
            <Recap totals={totals} year={year} onClose={() => onOpenChange(false)} />
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}
