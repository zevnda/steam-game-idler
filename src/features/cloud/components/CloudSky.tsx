import { cn } from '@heroui/react'
import { Logo } from '@/shared/components/dashboard/Logo'
import { usePlatformStore } from '@/shared/stores/platformStore'

// One cloud, drawn from circles so it stays sharp at any size. The shading is a gradient in the shape
// itself: a CSS `filter` over something this large and moving is slow on WebKit.
export const Puff = ({ className }: { className?: string }) => (
  <svg aria-hidden className={cn('pointer-events-none absolute', className)} viewBox='0 0 400 190'>
    <g className='fill-[url(#cloud-shade)]'>
      <path d='M95 66a52 52 0 0 1 4 0 68 68 0 0 1 117-41 60 60 0 0 1 80 33 55 55 0 0 1 14 109l-5 1H95a52 52 0 0 1 0-102Z' />
    </g>
  </svg>
)

// Every puff on the page uses this one gradient, so it's there once
export const CloudShade = () => (
  <svg aria-hidden className='absolute size-0'>
    <defs>
      <linearGradient id='cloud-shade' x1='0' x2='0' y1='0' y2='1'>
        <stop offset='0.3' stopColor='#fff' />
        <stop offset='1' stopColor='#cfe6fb' />
      </linearGradient>
    </defs>
  </svg>
)

// Two movements that don't take equally long, so it never looks like a loop
const FloatingLogo = ({ small }: { small?: boolean }) => (
  <span className='cloud-bob block'>
    <span
      className={cn(
        'cloud-tilt flex items-center justify-center bg-linear-to-br from-[#1b1c20] to-[#08090a] shadow-[0_18px_36px_-12px_#0b4c93]',
        small ? 'size-18 rounded-2xl' : 'size-24 rounded-3xl',
      )}
    >
      <Logo className='text-white' height={small ? 43 : 58} width={small ? 43 : 58} />
    </span>
  </span>
)

// The same for the top of a dialog, with the logo in the middle. While it's `rising` the ground clouds
// sink away and others come past from above, until it lands on them again.
export const SmallCloudSky = ({
  className,
  isRising = false,
}: {
  className?: string
  isRising?: boolean
}) => {
  const isStill = usePlatformStore(state => state.forceReducedMotion)
  const far = cn('absolute inset-0 transition-opacity duration-700', isRising && 'opacity-0')
  const ground = cn(
    'absolute inset-0 transition-[translate] duration-1000 ease-in-out',
    isRising && 'translate-y-full',
  )

  return (
    <div
      aria-hidden
      className={cn(
        'cloud-sky relative overflow-hidden',
        isStill && 'force-reduced-motion',
        className,
      )}
    >
      <div className={far}>
        <Puff className='cloud-drift-slow top-[12%] left-[8%] w-16 opacity-60' />
        <Puff className='cloud-drift top-[24%] right-[12%] w-20 opacity-60' />
      </div>
      <div className={cn('transition-opacity duration-700', !isRising && 'opacity-0')}>
        <Puff className='cloud-fall left-[6%] w-28 opacity-80 [--start:-0.4s] [--time:2.6s]' />
        <Puff className='cloud-fall right-[4%] w-36 opacity-90 [--start:-1.5s] [--time:2.2s]' />
        <Puff className='cloud-fall left-[30%] w-14 opacity-50 [--start:-2.1s] [--time:4.2s]' />
        <Puff className='cloud-fall right-[28%] w-16 opacity-50 [--start:-0.8s] [--time:3.6s]' />
        <Puff className='cloud-fall left-[-6%] w-32 opacity-80 [--start:-1.9s] [--time:3s]' />
        <Puff className='cloud-fall right-[14%] w-24 opacity-70 [--start:-2.7s] [--time:3.2s]' />
      </div>
      <div className={ground}>
        <Puff className='cloud-drift top-[76%] left-[-13%] w-60 opacity-80' />
        {/* A taller sky needs a bigger one, or its underside shows */}
        <Puff className='top-[57%] left-1/2 w-[var(--middle,13rem)] -translate-x-[46%]' />
      </div>
      <span className='absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[62%]'>
        <FloatingLogo small />
      </span>
      <div className={ground}>
        <Puff className='cloud-drift-slow top-[66%] right-[-17%] w-64 opacity-95' />
      </div>
    </div>
  )
}

// The sky behind a heading: sun, drifting clouds and the logo resting on one of them.
export const CloudSky = () => {
  const isStill = usePlatformStore(state => state.forceReducedMotion)

  return (
    <div
      aria-hidden
      className={cn('cloud-sky absolute inset-0', isStill && 'force-reduced-motion')}
    >
      {/* Far away ones float by, the near ones only sway. They appear to the right of the title, which is
          harder to read with one behind it */}
      <Puff className='cloud-pass top-[6%] w-28 opacity-40 [--start:-22s] [--time:70s]' />
      <Puff className='cloud-pass top-[30%] w-16 opacity-40 [--start:-68s] [--time:110s]' />
      <Puff className='cloud-pass top-[14%] w-20 opacity-40 [--start:-74s] [--time:90s]' />
      <Puff className='cloud-drift-slow top-[84%] left-[-5%] w-72 opacity-80' />
      <Puff className='cloud-drift top-[82%] left-[36%] w-64 opacity-80' />
      <Puff className='top-[52%] right-[6%] w-88' />
      <span className='absolute top-1/2 right-[15%] -translate-y-[66%]'>
        <FloatingLogo />
      </span>
      <Puff className='cloud-drift-slow top-[66%] right-[-7%] w-72 opacity-95' />
    </div>
  )
}
