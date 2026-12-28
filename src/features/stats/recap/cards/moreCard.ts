import type { Context } from '../canvas'
import type { RecapCard } from '../cards'
import {
  around,
  CARD_WIDTH,
  drawGlow,
  drawStars,
  drawText,
  ease,
  fillBackground,
  pop,
  roundedRect,
  withAlpha,
} from '../canvas'

const CENTER_X = CARD_WIDTH / 2
const LOCKED = [
  { name: ['Game of', 'the Year'], colors: ['#7a1420', '#f0a93c'] },
  { name: ['High', 'scores'], colors: ['#101c5c', '#22d3ee'] },
  { name: ['Every day', 'of it'], colors: ['#122163', '#8a6bd8'] },
  { name: ['Monthly', 'favorites'], colors: ['#23262e', '#f5b82e'] },
  { name: ['While you', 'were away'], colors: ['#160c3f', '#38d9a0'] },
  { name: ['Your type', 'of idler'], colors: ['#2a1a63', '#b79bff'] },
]
const SIZE = { width: 280, height: 420, gap: 28 }

const drawLock = (ctx: Context, y: number) => {
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 12
  ctx.beginPath()
  ctx.arc(0, y - 26, 27, Math.PI, 0)
  ctx.lineTo(27, y)
  ctx.moveTo(-27, y - 26)
  ctx.lineTo(-27, y)
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  roundedRect(ctx, -44, y - 6, 88, 68, 16)
  ctx.fill()
}

// The cards Gamer adds, for someone without it. The player puts its Upgrade button at the bottom.
export const moreCard: RecapCard = {
  id: 'more',
  glow: '#d946ef',
  isShown: ({ isFree }) => isFree,
  isOffer: true,
  draw: (ctx, _data, time) => {
    fillBackground(
      ctx,
      [
        [0, '#1d0b45'],
        [0.55, '#5a1585'],
        [1, '#1a0838'],
      ],
      500,
    )
    drawStars(ctx, time, { count: 140, seed: 83 })
    drawGlow(ctx, 900, 300, 760, '255 80 190', 0.5)
    drawGlow(ctx, 120, 1500, 760, '80 90 255', 0.45)
    withAlpha(ctx, ease(time, 0.1, 0.7), () => {
      drawText(ctx, "There's more", CENTER_X, 318, { size: 104, align: 'center' })
      drawText(ctx, 'to your year', CENTER_X, 430, { size: 104, align: 'center', color: '#ffb0ee' })
    })
    LOCKED.forEach(({ name, colors }, index) => {
      const column = (index % 3) - 1
      const row = Math.floor(index / 3)
      const x = CENTER_X + column * (SIZE.width + SIZE.gap)
      const y = 745 + row * (SIZE.height + SIZE.gap) + Math.sin(time * 1.4 + index) * 7
      const angle = column * 0.025
      around(ctx, x, y, { angle, scale: pop(time, 0.4 + index * 0.13, 0.6) }, () => {
        const { width, height } = SIZE
        const face = ctx.createLinearGradient(0, -height / 2, 0, height / 2)
        face.addColorStop(0, colors[0])
        face.addColorStop(1, colors[1])
        ctx.fillStyle = face
        roundedRect(ctx, -width / 2, -height / 2, width, height, 34)
        ctx.fill()
        ctx.fillStyle = 'rgb(10 4 30 / 0.35)'
        ctx.fill()
        ctx.strokeStyle = 'rgb(255 255 255 / 0.35)'
        ctx.lineWidth = 4
        ctx.stroke()
        drawLock(ctx, -60)
        name.forEach((line, at) =>
          drawText(ctx, line, 0, 96 + at * 48, { size: 40, align: 'center', maxWidth: width - 36 }),
        )
      })
    })
    withAlpha(ctx, ease(time, 1.5, 0.7), () =>
      drawText(ctx, 'Gamer tells the whole story', CENTER_X, 1510, {
        size: 48,
        weight: 600,
        align: 'center',
        color: '#f3d9ff',
      }),
    )
  },
}
