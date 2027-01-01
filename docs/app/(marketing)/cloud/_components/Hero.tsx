'use client'

import type { CSSProperties } from 'react'
import type { CoverId } from './facts'
import { useEffect, useRef, useState } from 'react'
import { BUY_HREF, COVERS, PRICE_TEXT } from './facts'
import { Puff, PuffShade, Stars } from './Sky'
import Image from 'next/image'
import Link from 'next/link'
import { Logo } from '@/app/(marketing)/_components/Logo'
import { PlayIcon } from '@/lib/icons'

// Where each game is: in SGI's window on the monitor, and on the cloud. Everything is in hundredths of
// the scene's width, so the whole drawing scales as one
const GAMES: { id: CoverId; pc: [number, number]; cloud: [number, number]; turn: number }[] = [
  { id: 'skywardIsles', pc: [18.6, 62.2], cloud: [12, 17], turn: -7 },
  { id: 'neonDrift', pc: [27, 62.2], cloud: [27, 12], turn: -3 },
  { id: 'orbitRunners', pc: [35.4, 62.2], cloud: [43.5, 8], turn: 2 },
  { id: 'emberAndAsh', pc: [43.8, 62.2], cloud: [59.5, 11.5], turn: 4 },
  { id: 'lastLantern', pc: [52.2, 62.2], cloud: [75, 16.5], turn: 8 },
]

// Long enough to read the title first
const FIRST_SWITCH_MS = 2200

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export default function Hero() {
  const [isOff, setIsOff] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const wasPressed = useRef(false)

  // It shows by itself once what the button does, unless the visitor was faster
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setTimeout(() => {
      if (!wasPressed.current) setIsOff(true)
    }, FIRST_SWITCH_MS)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!isOff) return
    const timer = setInterval(() => setSeconds(s => s + 1), 1000)
    return () => clearInterval(timer)
  }, [isOff])

  const press = () => {
    wasPressed.current = true
    setSeconds(0)
    setIsOff(!isOff)
  }

  return (
    <section aria-labelledby='cloud-title' className='cloud-hero' data-off={isOff}>
      <PuffShade />
      <div aria-hidden className='cloud-hero__night'>
        <Stars />
      </div>
      <Puff className='cloud-far top-[16%] left-[42%] w-28 opacity-60 max-lg:hidden' />
      <Puff className='cloud-far top-[70%] left-[-4%] w-64 opacity-60 max-lg:hidden' />

      <div className='cloud-container cloud-hero__grid'>
        <div className='cloud-hero__text'>
          <h1 id='cloud-title' className='cloud-h1'>
            Turn your PC off.
            <br />
            Keep idling.
          </h1>
          <p className='cloud-lead mt-7 max-w-[31rem]'>
            Steam Game Idler Cloud runs on our server. Your games keep idling, your cards keep
            dropping and your achievements keep unlocking while your PC is off.
          </p>
          <div className='mt-9 flex flex-wrap items-center gap-x-6 gap-y-4'>
            <Link prefetch={false} href={BUY_HREF} className='cloud-button'>
              Get Cloud
            </Link>
            <p className='text-base font-medium text-white'>{PRICE_TEXT}/month, cancel anytime</p>
          </div>
        </div>

        <div className='cloud-scene'>
          <div aria-hidden className='cloud-orb'>
            <span className='cloud-orb__sun' />
            <span className='cloud-orb__moon' />
          </div>
          <Puff className='cloud-scene__back' />

          {/* The desk, drawn in the same hundredths as the games above */}
          <svg aria-hidden className='cloud-desk' viewBox='0 0 100 100'>
            <path className='desk-metal' d='M37 84h12l2 8H35z' />
            <rect className='desk-metal' height='2' rx='1' width='24' x='31' y='91' />
            <rect className='desk-case' height='34' rx='2' width='54' x='14' y='51' />
            <rect className='desk-screen' height='30.5' rx='.9' width='50.6' x='15.7' y='52.7' />
            <g className='desk-window'>
              <rect fill='#1a1c21' height='5' rx='.9' width='50.6' x='15.7' y='52.7' />
              <rect
                fill='#ffffff'
                height='1.2'
                opacity='.85'
                rx='.6'
                width='11'
                x='20.6'
                y='54.6'
              />
              <circle cx='18.5' cy='55.2' fill='#fff' r='.9' />
              <rect fill='#3d414a' height='1' rx='.5' width='8' x='18.6' y='59.5' />
            </g>
            <rect className='desk-case' height='39' rx='2' width='16' x='74' y='53' />
            <rect fill='#000' height='20' opacity='.22' rx='1' width='11' x='76.5' y='69' />
            <circle className='desk-fan' cx='82' cy='79' fill='none' r='4' strokeWidth='1.1' />
            <path className='desk-mug' d='M2.5 83h7v7a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2z' />
            <path
              className='desk-mug-ear'
              d='M9.5 85h1.2a1.6 1.6 0 0 1 0 4.4H9.5'
              fill='none'
              strokeWidth='1.1'
            />
          </svg>

          {GAMES.map(({ id, pc, cloud, turn }, i) => (
            <span
              key={id}
              className='cloud-game'
              style={
                {
                  '--x0': pc[0],
                  '--y0': pc[1],
                  '--x1': cloud[0],
                  '--y1': cloud[1],
                  '--turn': `${turn}deg`,
                  '--i': i,
                } as CSSProperties
              }
            >
              <Image
                priority
                alt={COVERS[id].name}
                className='block h-auto w-full'
                sizes='120px'
                src={COVERS[id].src}
              />
              <span aria-hidden className='cloud-game__time'>
                <PlayIcon fontSize='0.8em' /> {clock(seconds)}
              </span>
            </span>
          ))}

          <button
            type='button'
            aria-label={isOff ? 'Turn the PC on' : 'Turn the PC off'}
            className='cloud-power'
            title={isOff ? 'Turn the PC on' : 'Turn the PC off'}
            onClick={press}
          >
            <svg
              aria-hidden
              fill='none'
              stroke='currentColor'
              strokeLinecap='round'
              strokeWidth='2.8'
              viewBox='0 0 24 24'
            >
              <path d='M12 3v8M6.5 6.8a8 8 0 1 0 11 0' />
            </svg>
          </button>

          <Puff className='cloud-scene__front cloud-scene__front--left' />
          <Puff className='cloud-scene__front cloud-scene__front--right' />
          <Puff className='cloud-scene__front cloud-scene__front--middle' />
          <span aria-hidden className='cloud-tile'>
            <Logo className='size-[58%]! text-white' />
          </span>
        </div>
      </div>

      <p aria-live='polite' className='sr-only'>
        {isOff ? 'The PC is off. 5 games are still idling in the Cloud' : 'The PC is on'}
      </p>
    </section>
  )
}
