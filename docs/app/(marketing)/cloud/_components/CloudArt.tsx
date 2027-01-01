import type { CSSProperties, ReactNode } from 'react'
import type { CoverId } from './facts'
import { COVERS } from './facts'
import { PUFF } from './Sky'

// The drawings for `WhatRuns`, in the style of the ones on the PRO page. Each is 300 x 220, with a cloud in
// front that the things stand in

const Float = ({
  children,
  time,
  delay = 0,
}: {
  children: ReactNode
  time: number
  delay?: number
}) => (
  <g
    className='cloud-art__float'
    style={{ '--time': `${time}s`, '--delay': `${delay}s` } as CSSProperties}
  >
    {children}
  </g>
)

const Cover = ({
  id,
  x,
  y,
  turn,
  width = 74,
  isIdling = false,
}: {
  id: CoverId
  x: number
  y: number
  turn: number
  width?: number
  isIdling?: boolean
}) => {
  const height = width * 1.5
  return (
    <g transform={`rotate(${turn} ${x + width / 2} ${y + height})`}>
      <clipPath id={`art-${id}-${x}`}>
        <rect height={height} rx='8' width={width} x={x} y={y} />
      </clipPath>
      <image
        clipPath={`url(#art-${id}-${x})`}
        height={height}
        href={COVERS[id].src.src}
        width={width}
        x={x}
        y={y}
      />
      {isIdling && (
        <g>
          <circle cx={x + 15} cy={y + 15} fill='#0a0c10' r='9.5' />
          <path d={`M${x + 12.5} ${y + 10.6}v8.8l7.2-4.4z`} fill='#7ce0a3' />
        </g>
      )}
    </g>
  )
}

const TradingCard = ({
  x,
  y,
  turn,
  sky,
  children,
}: {
  x: number
  y: number
  turn: number
  sky: string
  children: ReactNode
}) => (
  <g transform={`translate(${x} ${y}) rotate(${turn} 34 46)`}>
    <rect fill='#ffcf7a' height='94' rx='8' width='68' />
    <rect fill={sky} height='62' rx='4' width='56' x='6' y='6' />
    {children}
    <rect fill='#a8571f' height='5' rx='2.5' width='34' x='8' y='75' />
    <rect fill='#a8571f' height='4' opacity='.55' rx='2' width='22' x='8' y='84' />
    <circle cx='55' cy='81' fill='#a8571f' r='5' />
  </g>
)

const Art = ({ children }: { children: ReactNode }) => (
  <svg aria-hidden className='cloud-art' viewBox='0 0 300 220'>
    {children}
    <path d={PUFF} fill='url(#cloud-shade)' transform='translate(-2 96) scale(.76 .65)' />
  </svg>
)

export const IdlingArt = () => (
  <Art>
    <Float delay={-1} time={5}>
      <Cover isIdling id='crimsonCircuit' turn={-13} x={62} y={36} />
    </Float>
    <Float delay={-3} time={6}>
      <Cover isIdling id='pixelHarvest' turn={12} x={166} y={34} />
    </Float>
    <Float time={4.4}>
      <Cover isIdling id='neonDrift' turn={0} width={84} x={108} y={12} />
    </Float>
  </Art>
)

export const CardsArt = () => (
  <Art>
    <Float delay={-2} time={5.4}>
      <TradingCard sky='#3f9ae8' turn={-15} x={52} y={42}>
        <path d='M6 68V52l15-20 13 17 8-9 20 20v8z' fill='#dff0ff' />
        <circle cx='48' cy='20' fill='#ffe9a3' r='7' />
      </TradingCard>
    </Float>
    <Float delay={-0.5} time={6.2}>
      <TradingCard sky='#7a4fd8' turn={14} x={178} y={40}>
        <circle cx='34' cy='37' fill='#d9c8ff' r='14' />
        <ellipse
          cx='34'
          cy='37'
          fill='none'
          rx='24'
          ry='6'
          stroke='#ffcf7a'
          strokeWidth='3.5'
          transform='rotate(-18 34 37)'
        />
      </TradingCard>
    </Float>
    <Float delay={-3} time={4.6}>
      <TradingCard sky='#e5533d' turn={-2} x={115} y={10}>
        <path d='m34 12 5 7v28H29V19z' fill='#fff' />
        <path d='M22 46h24v5H22zM31.500 51h5v11h-5z' fill='#ffcf7a' />
      </TradingCard>
    </Float>
  </Art>
)

export const AchievementArt = () => (
  <Art>
    <circle cx='150' cy='80' fill='none' r='66' stroke='#0f4b9c' strokeWidth='11' />
    <circle
      className='cloud-art__ring'
      cx='150'
      cy='80'
      fill='none'
      pathLength='100'
      r='66'
      stroke='#ffd76f'
      strokeLinecap='round'
      strokeWidth='11'
      transform='rotate(-90 150 80)'
    />
    <path
      d='M122 52h-16c0 20 7 30 22 32M178 52h16c0 20-7 30-22 32'
      fill='none'
      stroke='#f0a53a'
      strokeWidth='8'
    />
    <path d='M119 42h62v22c0 21-12 34-31 34s-31-13-31-34z' fill='#ffc24d' />
    <path d='M143 96h14v14h-14z' fill='#f0a53a' />
    <path d='M129 109h42v11h-42z' fill='#a8571f' />
    <path
      d='m150 50 5 10.500 11.500 1.500-8.500 8 2 11.500-10-5.500-10 5.500 2-11.500-8.500-8 11.500-1.500z'
      fill='#fff'
    />
    <Float time={4}>
      <g transform='rotate(9 246 44)'>
        <rect fill='#1f9d57' height='42' rx='10' width='42' x='225' y='23' />
        <path d='m249 29-13 18h8l-3 13 14-19h-8z' fill='#fff' />
      </g>
    </Float>
    <Float delay={-2} time={5}>
      <g transform='rotate(-10 52 62)'>
        <rect fill='#d6408a' height='38' rx='9' width='38' x='33' y='43' />
        <path d='m40 71-2-16 7 5 7-9 7 9 7-5-2 16z' fill='#fff' />
      </g>
    </Float>
  </Art>
)

export const AutomaticArt = () => (
  <Art>
    <Float delay={-1.5} time={5.6}>
      <Cover isIdling id='frostbound' turn={-9} width={68} x={44} y={46} />
    </Float>
    <Float delay={-3.5} time={5}>
      <Cover isIdling id='mossyKingdom' turn={9} width={68} x={190} y={46} />
    </Float>
    <g className='cloud-art__hourglass'>
      <path
        d='M124 24h52c0 30-16 34-16 48s16 18 16 48h-52c0-30 16-34 16-48s-16-18-16-48z'
        fill='#eaf5ff'
      />
      <path d='M132 44h36c-3 12-12 16-15 24h-6c-3-8-12-12-15-24z' fill='#ffb347' />
      <path d='M128 120c1-16 10-24 22-28 12 4 21 12 22 28z' fill='#ffb347' />
      <path d='M148.500 66h3v34h-3z' fill='#ffb347' />
      <rect fill='#0d2f63' height='12' rx='6' width='68' x='116' y='14' />
      <rect fill='#0d2f63' height='12' rx='6' width='68' x='116' y='117' />
    </g>
  </Art>
)

export const FreeGamesArt = () => (
  <Art>
    <Float delay={-1} time={5}>
      <Cover id='skywardIsles' turn={-13} width={62} x={76} y={20} />
    </Float>
    <Float delay={-3} time={5.8}>
      <Cover id='orbitRunners' turn={13} width={62} x={162} y={20} />
    </Float>
    <Float time={4.4}>
      <Cover id='emberAndAsh' turn={0} width={70} x={115} y={4} />
      <g transform='translate(0 54) rotate(-6 150 24)'>
        <rect fill='#b8f04a' height='25' rx='6' width='66' x='117' y='11' />
        <text fill='#16330a' fontSize='17' fontWeight='800' textAnchor='middle' x='150' y='29.500'>
          -100%
        </text>
      </g>
    </Float>
    <path d='M84 104h132v72H84z' fill='#e5483d' />
    <path d='M76 88h148v22H76z' fill='#ff6a57' />
    <path d='M138 88h24v88h-24z' fill='#ffd76f' />
  </Art>
)

const Piece = ({ x, y, fill }: { x: number; y: number; fill: string }) => (
  <path
    d='M4 14h17a10 10 0 1 1 18 0h17v17a10 10 0 1 1 0 18v17H39a10 10 0 1 0-18 0H4V49a10 10 0 1 0 0-18z'
    fill={fill}
    transform={`translate(${x} ${y})`}
  />
)

const PICTURES = {
  hills: (
    <path
      d='M8 52V42l13-15 11 12 8-7 22 15v5a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z'
      fill='#fff'
      opacity='.75'
    />
  ),
  sword: <path d='m35 14 4 6v19h6v5h-7v7h-6v-7h-7v-5h6V20z' fill='#fff' opacity='.85' />,
  planet: (
    <g>
      <circle cx='35' cy='32' fill='#fff' opacity='.8' r='11' />
      <ellipse
        cx='35'
        cy='32'
        fill='none'
        rx='20'
        ry='5'
        stroke='#fff'
        strokeWidth='3'
        transform='rotate(-18 35 32)'
      />
    </g>
  ),
  star: (
    <path
      d='m35 17 4.500 9.500 10.500 1.300-7.700 7.200 2 10.300-9.300-5-9.300 5 2-10.300-7.700-7.200 10.500-1.300z'
      fill='#fff'
      opacity='.85'
    />
  ),
  gem: <path d='M25 20h20l8 10-18 18-18-18z' fill='#fff' opacity='.8' />,
  crown: <path d='m20 44-3-20 10 7 8-12 8 12 10-7-3 20z' fill='#fff' opacity='.85' />,
}

const Item = ({
  x,
  y,
  sky,
  picture,
  price,
}: {
  x: number
  y: number
  sky: string
  picture: keyof typeof PICTURES
  price?: string
}) => (
  <g transform={`translate(${x} ${y})`}>
    <rect fill='#262a33' height='84' rx='8' width='70' />
    <rect fill={sky} height='48' rx='4' width='54' x='8' y='8' />
    {PICTURES[picture]}
    <rect fill='#8d97a8' height='5' rx='2.5' width='38' x='8' y='64' />
    {price && (
      <g transform='rotate(-5 50 14)'>
        <rect fill='#7ce0a3' height='22' rx='6' width='48' x='30' y='-4' />
        <text fill='#0c2a1b' fontSize='13' fontWeight='700' textAnchor='middle' x='54' y='11.5'>
          {price}
        </text>
      </g>
    )}
  </g>
)

// The PC from the top of the page, closer by, with SGI open on what needs it
export const DeskArt = () => (
  <svg aria-hidden className='cloud-desk-art' viewBox='0 0 620 440'>
    <path className='desk-metal' d='M252 372h116l14 58H238z' />
    <rect className='desk-metal' height='14' rx='7' width='220' x='200' y='426' />
    <rect className='desk-case' height='366' rx='20' width='540' x='40' y='12' />
    <rect fill='#0d0f13' height='334' rx='8' width='508' x='56' y='28' />
    <path d='M56 36a8 8 0 0 1 8-8h492a8 8 0 0 1 8 8v28H56z' fill='#1a1c21' />
    <circle cx='78' cy='46' fill='#fff' r='7' />
    <rect fill='#fff' height='8' opacity='.85' rx='4' width='96' x='94' y='42' />

    <rect fill='#171a20' height='262' rx='12' width='270' x='74' y='82' />
    <text fill='#fff' fontSize='17' fontWeight='600' x='92' y='112'>
      Inventory Manager
    </text>
    <Item picture='hills' price='$0.12' sky='#3f9ae8' x={92} y={134} />
    <Item picture='sword' price='$0.08' sky='#e5533d' x={174} y={134} />
    <Item picture='planet' sky='#7a4fd8' x={256} y={134} />
    <Item picture='star' sky='#e0973a' x={92} y={236} />
    <Item picture='gem' price='$0.31' sky='#2fa36b' x={174} y={236} />
    <Item picture='crown' sky='#d6408a' x={256} y={236} />

    <rect fill='#171a20' height='262' rx='12' width='186' x='360' y='82' />
    <text fill='#fff' fontSize='17' fontWeight='600' x='378' y='112'>
      Plugins
    </text>
    <Piece fill='#6fbdfb' x={388} y={146} />
    <Piece fill='#ffc24d' x={452} y={146} />
    <Piece fill='#e56a9f' x={388} y={212} />
    <g className='cloud-art__piece'>
      <Piece fill='#7ce0a3' x={452} y={212} />
    </g>

    <path className='desk-mug' d='M0 376h42v42a12 12 0 0 1-12 12H12a12 12 0 0 1-12-12z' />
    <path className='desk-mug-ear' d='M42 388h6a10 10 0 0 1 0 24h-6' fill='none' strokeWidth='7' />
  </svg>
)
