import { useTranslation } from 'react-i18next'
import { Button } from '@heroui/react'
import { TierBadge } from '@/shared/components/TierBadge'
import { useProModalStore } from '@/shared/stores/proModalStore'

interface UpgradeButtonProps {
  // Runs first, for a window of its own that has to get out of the way
  onBefore?: () => void
}

export const UpgradeButton = ({ onBefore }: UpgradeButtonProps) => {
  const { t } = useTranslation()
  const openProModalWithTier = useProModalStore(state => state.openWithTier)
  return (
    <Button
      className='bg-white text-black shadow-lg hover:bg-white/85'
      onPress={() => {
        onBefore?.()
        openProModalWithTier('gamer')
      }}
    >
      {t('dashboard.settings.subscription.status.upgrade')}
      {/* The badge's own colours are made for a dark background */}
      <span className='flex rounded-full bg-[#1c0b2e]'>
        <TierBadge tier='gamer' />
      </span>
    </Button>
  )
}
