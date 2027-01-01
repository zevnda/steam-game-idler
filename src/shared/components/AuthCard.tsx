import type { ReactNode } from 'react'

interface AuthCardProps {
  title?: ReactNode
  children: ReactNode
  description?: ReactNode
  className?: string
}

// Shared by every sign-in screen (agent-mode credentials/guard-code, local-mode account picker)
// so the layout only exists in one place. Plain centered divs, not a HeroUI `Card` - main's
// SignIn.tsx has no panel around its sign-in content at all, just centered text/controls directly
// on the page (see AuthLayout.tsx's port comment), and `Card` kept dragging in panel chrome
// (padding, shadow, rounded corners) this screen never wanted.
const AuthCard = ({
  title,
  children,
  description,
  className = 'w-full max-w-96',
}: AuthCardProps) => {
  return (
    <div className={`flex flex-col ${className}`}>
      <div className='mb-8 flex flex-col items-center gap-3 text-center'>
        <p className='text-2xl font-semibold leading-7 text-foreground'>{title}</p>
        {description && <p className='text-sm text-balance text-muted'>{description}</p>}
      </div>
      <div className='flex flex-1 flex-col gap-1'>{children}</div>
    </div>
  )
}

export default AuthCard
