'use client'

import type { CSSProperties, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { COVERS } from './facts'
import { Puff, Stars } from './Sky'
import Image from 'next/image'
import { CardFarmingIcon, PauseIcon, PhoneIcon, TrophyIcon } from '@/lib/icons'

interface Moment {
  time: string
  // The sky's at that hour, for its stop on the line
  color: string
  title: string
  text: string
  shows: ReactNode
}

const Row = ({
  cover,
  icon,
  title,
  text,
}: {
  cover?: keyof typeof COVERS
  icon: ReactNode
  title: string
  text: string
}) => (
  <div data-ui className='cloud-row'>
    {cover ? (
      <Image alt='' className='h-16 w-auto rounded-md' sizes='44px' src={COVERS[cover].src} />
    ) : (
      <span className='grid h-16 w-11 place-items-center rounded-md bg-white/10 text-white'>
        {icon}
      </span>
    )}
    <span className='min-w-0 flex-1'>
      <span className='block text-base font-semibold text-white'>{title}</span>
      <span className='block text-[15px] text-[#b9cbe6]'>{text}</span>
    </span>
    {cover && <span className='text-[#6fbdfb]'>{icon}</span>}
  </div>
)

const MOMENTS: Moment[] = [
  {
    time: '23:10',
    color: '#e99573',
    title: 'You shut your PC down.',
    text: 'Your games were already running in the Cloud, so nothing stops and nothing has to start again.',
    shows: (
      <div data-ui className='flex gap-2.5'>
        {(['skywardIsles', 'neonDrift', 'orbitRunners', 'emberAndAsh', 'lastLantern'] as const).map(
          id => (
            <Image
              key={id}
              alt={COVERS[id].name}
              className='h-auto w-[17%] max-w-20 rounded-md'
              sizes='80px'
              src={COVERS[id].src}
            />
          ),
        )}
      </div>
    ),
  },
  {
    time: '00:46',
    color: '#7f8fe0',
    title: 'A trading card drops.',
    text: 'Card Farming works through the games with cards left, and moves on to the next one by itself.',
    shows: (
      <Row
        cover='emberAndAsh'
        icon={<CardFarmingIcon fontSize={22} />}
        title='Ember & Ash'
        text='2 card drops left'
      />
    ),
  },
  {
    time: '03:12',
    color: '#86a8e0',
    title: 'An achievement unlocks.',
    text: 'Achievement Unlocker keeps to your order and the waiting times you picked, also at three in the morning.',
    shows: (
      <Row
        cover='orbitRunners'
        icon={<TrophyIcon fontSize={22} />}
        title='Orbit Runners'
        text='18 of 42 unlocked'
      />
    ),
  },
  {
    time: '07:35',
    color: '#ffd3a1',
    title: 'You check on it over breakfast.',
    text: 'Your phone shows what ran all night. Your PC is still off.',
    shows: (
      <Row
        icon={<PhoneIcon fontSize={22} />}
        title='Everything is running'
        text='5 games idling, online since 23:10'
      />
    ),
  },
  {
    time: '18:20',
    color: '#6fbdfb',
    title: 'You sit down to play.',
    text: 'The Cloud pauses, so it never gets in your way. About a minute after you stop, it carries on.',
    shows: (
      <Row
        icon={<PauseIcon fontSize={22} />}
        title='Paused while you play'
        text='5 games are waiting'
      />
    ),
  },
]

// A day goes by in the window while the moments scroll past it
export default function Day() {
  const list = useRef<HTMLOListElement>(null)
  const [now, setNow] = useState(0)

  // The line runs from the first stop to the last, and the moon on it keeps to the reader's place. A moment
  // begins when it gets to that stop
  useEffect(() => {
    const line = list.current
    if (!line) return
    const stops = [...line.querySelectorAll<HTMLElement>('.cloud-stop')]
    let frame = 0
    const follow = () => {
      frame = 0
      const top = line.getBoundingClientRect().top
      const places = stops.map(stop => {
        const box = stop.getBoundingClientRect()
        return box.top + box.height / 2 - top
      })
      const first = places[0]
      const last = places[places.length - 1]
      // Below the middle on a phone, where the window takes the upper part
      const reader = innerHeight * (innerWidth < 1024 ? 0.6 : 0.45) - top
      const at = Math.min(last, Math.max(first, reader))
      line.style.setProperty('--from', `${first}px`)
      line.style.setProperty('--length', `${last - first}px`)
      line.style.setProperty('--at', `${at - first}px`)
      setNow(places.findLastIndex(place => place <= at + 1))
    }
    const onScroll = () => {
      frame ||= requestAnimationFrame(follow)
    }
    follow()
    addEventListener('scroll', onScroll, { passive: true })
    const sizes = new ResizeObserver(onScroll)
    sizes.observe(line)
    return () => {
      removeEventListener('scroll', onScroll)
      sizes.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <section aria-labelledby='day-title' className='cloud-day'>
      <div className='cloud-container'>
        <h2 id='day-title' className='cloud-h2 max-w-[46rem]'>
          What happens after you switch it off
        </h2>
        <div className='cloud-day__grid'>
          <div aria-hidden className='cloud-window' data-now={now}>
            <div className='cloud-window__sky cloud-window__sky--dusk' />
            <div className='cloud-window__sky cloud-window__sky--night'>
              <Stars count={46} />
            </div>
            <div className='cloud-window__sky cloud-window__sky--dawn' />
            <div className='cloud-window__sky cloud-window__sky--noon' />
            <span className='cloud-window__sun' />
            <span className='cloud-window__moon' />
            <Puff className='cloud-far top-[22%] left-[-12%] w-[46%] opacity-50' />
            <Puff className='bottom-[-13%] left-[-22%] w-[80%]' />
            <Puff className='right-[-26%] bottom-[-10%] w-[84%]' />
            <Puff className='bottom-[-17%] left-[6%] w-[88%]' />
            <span className='cloud-window__clock'>{MOMENTS[now].time}</span>
          </div>
          <ol ref={list} className='cloud-line' data-now={now}>
            {MOMENTS.map(({ time, color, title, text, shows }, i) => (
              <li
                key={time}
                className='cloud-moment'
                data-now={now === i}
                data-passed={i <= now}
                style={{ '--stop': color } as CSSProperties}
              >
                <h3 className='cloud-h3 relative'>
                  <span aria-hidden className='cloud-stop' />
                  <span className='cloud-moment__title block'>
                    <span className='block text-[#8fd0ff] tabular-nums'>{time}</span>
                    {title}
                  </span>
                </h3>
                <p className='cloud-text mt-4 max-w-[30rem]'>{text}</p>
                <div className='mt-7 max-w-[30rem]'>{shows}</div>
              </li>
            ))}
            <li aria-hidden className='cloud-line__head' />
          </ol>
        </div>
      </div>
    </section>
  )
}
