import type { ReactNode } from 'react'
import { UpgradeButton } from './UpgradeButton'

// Something only Gamer has, out of focus behind an Upgrade button. `children` are made up: what they'd
// really show isn't even recorded without the plan.
export const LockedPreview = ({ children }: { children: ReactNode }) => (
  <div className='relative'>
    <div aria-hidden inert className='opacity-45 blur-[6px] select-none'>
      {children}
    </div>
    <div className='absolute inset-0 flex items-center justify-center'>
      <UpgradeButton />
    </div>
  </div>
)
