'use client'

import { useState } from 'react'
import { PRICE, PRICE_TEXT } from './facts'

const DAYS = 30.4

const Slider = ({
  label,
  shown,
  ...input
}: {
  label: string
  shown: string
  min: number
  max: number
  step: number
  value: number
  onSlide: (value: number) => void
}) => {
  const { onSlide, ...rest } = input
  const fill = ((rest.value - rest.min) / (rest.max - rest.min)) * 100
  return (
    <label className='block'>
      <span className='flex items-baseline justify-between gap-4 text-lg text-white'>
        {label} <b className='font-semibold tabular-nums'>{shown}</b>
      </span>
      <input
        {...rest}
        type='range'
        className='cloud-range'
        style={{ '--fill': `${fill}%` } as React.CSSProperties}
        onChange={e => onSlide(Number(e.target.value))}
      />
    </label>
  )
}

export default function Calculator() {
  const [watts, setWatts] = useState(90)
  const [hours, setHours] = useState(24)
  const [cents, setCents] = useState(18)
  const cost = (watts * hours * DAYS * cents) / 100_000
  const isCheaper = cost < PRICE

  return (
    <section aria-labelledby='cost-title' className='cloud-section cloud-section--deep'>
      <div className='cloud-container cloud-cost'>
        <div>
          <h2 id='cost-title' className='cloud-h2'>
            Leaving your PC on isn&apos;t free
          </h2>
          <p className='cloud-text mt-6 max-w-[30rem]'>
            If you idle a lot, your PC probably runs day and night for it. Put in your own numbers
            and see what that adds to your power bill.
          </p>
          <div className='mt-10 flex max-w-[30rem] flex-col gap-8'>
            <Slider
              label='Power it uses'
              max={400}
              min={10}
              shown={`${watts} W`}
              step={5}
              value={watts}
              onSlide={setWatts}
            />
            <Slider
              label='Hours a day'
              max={24}
              min={1}
              shown={`${hours} h`}
              step={1}
              value={hours}
              onSlide={setHours}
            />
            <Slider
              label='Price per kWh'
              max={60}
              min={5}
              shown={`$${(cents / 100).toFixed(2)}`}
              step={1}
              value={cents}
              onSlide={setCents}
            />
          </div>
          <p className='mt-8 max-w-[30rem] text-base text-[#b9cbe6]'>
            A laptop uses around 15 to 30 W while it idles games, a desktop more like 60 to 120 W.
            Prices are in USD.
          </p>
        </div>
        <div className='cloud-bill'>
          <p className='text-lg text-white'>Your PC</p>
          <p aria-live='polite' className='cloud-bill__sum'>
            ${cost.toFixed(2)}
          </p>
          <div
            className='cloud-bill__bar'
            style={{ width: `${Math.min(100, Math.max(4, (cost / 20) * 100))}%` }}
          />
          <p className='mt-12 text-lg text-white'>Cloud</p>
          <p className='cloud-bill__sum text-[#8fd0ff]'>{PRICE_TEXT}</p>
          <div
            className='cloud-bill__bar cloud-bill__bar--cloud'
            style={{ width: `${(PRICE / 20) * 100}%` }}
          />
          <p className='mt-12 max-w-[26rem] text-lg leading-relaxed text-white'>
            {isCheaper
              ? 'Leaving it on is cheaper with these numbers. You pay for the quiet, and for your phone as the remote.'
              : `That's $${(cost - PRICE).toFixed(2)} a month less, and a PC that gets to rest.`}
          </p>
        </div>
      </div>
    </section>
  )
}
