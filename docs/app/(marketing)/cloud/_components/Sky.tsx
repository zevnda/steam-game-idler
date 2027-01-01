import type { CSSProperties } from 'react'

export const PUFF =
  'M95 66a52 52 0 0 1 4 0 68 68 0 0 1 117-41 60 60 0 0 1 80 33 55 55 0 0 1 14 109l-5 1H95a52 52 0 0 1 0-102Z'

// The app's own cloud, so the page and SGI show the same one
export const Puff = ({ className = '', style }: { className?: string; style?: CSSProperties }) => (
  <svg aria-hidden className={`cloud-puff ${className}`} style={style} viewBox='0 0 400 190'>
    <path d={PUFF} fill='url(#cloud-shade)' />
    {/* Laid over it at night, so the change can fade */}
    <path className='cloud-puff__night' d={PUFF} fill='url(#cloud-shade-night)' />
  </svg>
)

// Every puff is filled with these, so they have to be on the page once
export const PuffShade = () => (
  <svg aria-hidden className='absolute size-0'>
    <defs>
      <linearGradient id='cloud-shade' x1='0' x2='0' y1='0' y2='1'>
        <stop offset='0.3' stopColor='#fff' />
        <stop offset='1' stopColor='#cfe6fb' />
      </linearGradient>
      <linearGradient id='cloud-shade-night' x1='0' x2='0' y1='0' y2='1'>
        <stop offset='0.15' stopColor='#86a8e0' />
        <stop offset='1' stopColor='#3a5c9c' />
      </linearGradient>
    </defs>
  </svg>
)

const random = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
// Rounded, or the server and the browser can disagree on the last digit
const STARS = Array.from({ length: 70 }, (_, i) => ({
  x: (random(i) * 100).toFixed(2),
  y: (random(i + 200) * 100).toFixed(2),
  size: (1 + random(i + 400) * 2).toFixed(1),
  opacity: (0.35 + random(i + 600) * 0.65).toFixed(2),
}))

export const Stars = ({ count = 70 }: { count?: number }) => (
  <div aria-hidden className='absolute inset-0'>
    {STARS.slice(0, count).map(({ x, y, size, opacity }) => (
      <span
        key={`${x}-${y}`}
        className='absolute rounded-full bg-white'
        style={{ left: `${x}%`, top: `${y}%`, width: `${size}px`, height: `${size}px`, opacity }}
      />
    ))}
  </div>
)
