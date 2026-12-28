import { Button } from '@heroui/react'
import { ArrowUpIcon } from '@/shared/icons'

interface BackToTopButtonProps {
  visible: boolean
  onPress: () => void
}

// Floating action button anchored to the nearest `relative` ancestor - every call site is a
// scrollable game-card list/grid's own container (a react-window scroll root or a `TabPanel`), so
// "bottom right" here means bottom-right of that list's own viewport, not the whole app window -
// see useBackToTop.ts for why each surface tracks its own independent scroll position.
export const BackToTopButton = ({ visible, onPress }: BackToTopButtonProps) => {
  return (
    <Button
      isIconOnly
      className={`absolute bottom-4 right-4 z-10 shadow-lg transition-all duration-200 ease-out ${
        visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0'
      }`}
      variant='secondary'
      onPress={onPress}
    >
      <ArrowUpIcon fontSize={18} />
    </Button>
  )
}
