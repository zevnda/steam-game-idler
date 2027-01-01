'use client'

import type { CoverId } from './facts'
import { useState } from 'react'
import { COVERS } from './facts'
import { Puff } from './Sky'
import Image from 'next/image'
import { CloudIcon, GamesIcon, IdlingIcon, PlayIcon } from '@/lib/icons'

const IDS = Object.keys(COVERS) as CoverId[]

// The phone page's Games tab, with games that can really be tapped
export default function Phone() {
  const [idling, setIdling] = useState<CoverId[]>(['neonDrift', 'skywardIsles', 'orbitRunners'])
  const toggle = (id: CoverId) =>
    setIdling(idling.includes(id) ? idling.filter(other => other !== id) : [...idling, id])

  return (
    <section aria-labelledby='phone-title' className='cloud-phone-section'>
      <Puff className='cloud-far top-[12%] left-[44%] w-40 opacity-60 max-lg:hidden' />
      <Puff className='bottom-[-9rem] left-[-8rem] w-[34rem] max-lg:hidden' />
      <Puff className='right-[-11rem] bottom-[-7rem] w-[38rem]' />
      <div className='cloud-container cloud-phone-section__grid'>
        <div className='lg:self-center lg:pb-20'>
          <h2 id='phone-title' className='cloud-h2'>
            Start a game from the bus
          </h2>
          <p className='cloud-lead mt-6 max-w-[30rem]'>
            Scan a code in SGI once, and your phone is connected. You see what&apos;s running, and
            start or stop games, Card Farming, Achievement Unlocker and Automatic Idler.
          </p>
          <p className='cloud-lead mt-5 max-w-[30rem]'>
            It&apos;s a web page that installs like an app, so there&apos;s nothing to find in a
            store. What you change on your phone shows up in SGI straight away.
          </p>
          <p className='mt-8 text-lg font-semibold text-white'>Go on, tap a few games.</p>
        </div>

        <div data-ui className='cloud-phone'>
          <div className='cloud-phone__screen'>
            <div className='flex items-center gap-2.5 px-4 pt-7 pb-4'>
              <p className='text-[26px] font-bold tracking-tight text-white'>Games</p>
              <span className='rounded-full bg-white/12 px-2.5 py-0.5 text-[13px] font-semibold text-white tabular-nums'>
                {IDS.length}
              </span>
            </div>
            <div className='grid grid-cols-3 gap-2.5 px-4'>
              {IDS.map(id => {
                const isIdling = idling.includes(id)
                return (
                  <button
                    key={id}
                    type='button'
                    aria-label={`${COVERS[id].name}: ${isIdling ? 'stop' : 'start'} idling`}
                    aria-pressed={isIdling}
                    className='cloud-phone__game'
                    onClick={() => toggle(id)}
                  >
                    <Image
                      alt=''
                      className='block h-auto w-full'
                      sizes='110px'
                      src={COVERS[id].src}
                    />
                    <span className='cloud-phone__state'>
                      <PlayIcon fontSize={10} /> Idling
                    </span>
                  </button>
                )
              })}
            </div>
            <div aria-hidden className='cloud-phone__tabs'>
              <span>
                <CloudIcon fontSize={22} /> Cloud
              </span>
              <span className='text-white'>
                <GamesIcon fontSize={22} /> Games
              </span>
              <span className='relative'>
                <IdlingIcon fontSize={22} /> Idling
                <b className='cloud-phone__count'>{idling.length}</b>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
