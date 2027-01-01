import type { CloudAccount } from '../types'
import { cloudStartBy } from '../utils'
import { CloudShade, Puff } from './CloudSky'
import { cn } from '@heroui/react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { AppTooltip } from '@/shared/components/AppTooltip'
import { useIsActiveRoute } from '@/shared/hooks/useIsActiveRoute'
import { CloudIcon } from '@/shared/icons'
import { useCloudStore } from '@/shared/stores/cloudStore'
import { usePlatformStore } from '@/shared/stores/platformStore'
import { navigateWithPageTransition } from '@/shared/utils/pageTransition'

const HREF = '/dashboard/cloud'

const useHasStatus = (wanted: CloudAccount['status']) =>
  useCloudStore(state =>
    Object.values(state.states).some(({ accounts }) =>
      accounts.some(({ status }) => status === wanted),
    ),
  )

// Meant to stand out from the plain items below it. Folded it's a small square of sky with the icon.
export const CloudSidebarItem = ({ collapsed }: { collapsed: boolean }) => {
  const router = useRouter()
  const isActive = useIsActiveRoute(HREF)
  const isStill = usePlatformStore(state => state.forceReducedMotion)
  // Until an account is added, so closing the dialog that says so isn't the end of it
  const isIn = useCloudStore(state =>
    Object.values(state.entries).some(entry => cloudStartBy(entry) !== null),
  )

  const isRunning = useCloudStore(state => Object.values(state.running).some(Boolean))
  // Nothing runs until they do, so it shows on every page
  const isSignedOut = useHasStatus('signed_out')
  const isPaused = useHasStatus('paused')
  const chip = isSignedOut
    ? 'Sign in'
    : isPaused
      ? 'Paused'
      : isRunning
        ? 'On'
        : isIn
          ? "You're in!"
          : 'Beta'
  const label = isSignedOut
    ? 'Cloud: sign in again'
    : isIn && !isRunning
      ? "Cloud: you're in!"
      : 'Cloud'
  const link = (
    <Link
      aria-label={collapsed ? label : undefined}
      className={cn(
        'cloud-nav group relative flex h-11 shrink-0 items-center gap-3 overflow-hidden rounded-xl px-3 text-sm font-bold text-white outline-none',
        'focus-visible:ring-2 focus-visible:ring-focus',
        collapsed && 'justify-center px-0',
        isActive && 'cloud-nav-active',
        isIn && !isRunning && !isActive && 'cloud-nav-in',
        isStill && 'force-reduced-motion',
      )}
      href={HREF}
      onClick={event => {
        event.preventDefault()
        void navigateWithPageTransition(router, HREF)
      }}
    >
      <CloudShade />
      {/* Far enough left that the label on the right covers only its edge */}
      {!collapsed && <Puff className='cloud-nav-puff top-[34%] left-[46%] w-24 opacity-60' />}
      <CloudIcon className='relative shrink-0' fontSize={20} />
      {!collapsed && (
        <>
          <span className='relative'>Cloud</span>
          <span className='relative ml-auto rounded-full bg-white px-2 py-0.5 text-[11px] text-[#1f78d8]'>
            {chip}
          </span>
        </>
      )}
    </Link>
  )
  if (!collapsed) return link

  return (
    <AppTooltip.Root delay={300}>
      <AppTooltip.Trigger>{link}</AppTooltip.Trigger>
      <AppTooltip.Content placement='right'>{label}</AppTooltip.Content>
    </AppTooltip.Root>
  )
}
