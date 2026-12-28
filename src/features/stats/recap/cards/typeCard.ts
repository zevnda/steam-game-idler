import type { Context } from '../canvas'
import type { RecapCard } from '../cards'
import type { RecapData } from '../recapData'
import {
  around,
  CARD_WIDTH,
  drawGlow,
  drawStars,
  drawStarShape,
  drawText,
  ease,
  fillBackground,
  mix,
  pop,
  roundedRect,
  withAlpha,
} from '../canvas'

const CENTER_X = CARD_WIDTH / 2
const CENTER_Y = 830
const GOLD = '#f3cf85'

interface IdlerType {
  name: string
  lines: [string, string]
  // How far past an already impressive year this one went, so the types can be compared
  score: (data: RecapData) => number
  drawSymbol: (ctx: Context) => void
}

const TYPES: IdlerType[] = [
  {
    name: 'The Collector',
    lines: ['Sees a card drop,', 'needs the whole set'],
    score: ({ total }) => (total.cards ?? 0) / 300,
    drawSymbol: ctx => {
      for (const angle of [-0.32, 0, 0.32]) {
        ctx.save()
        ctx.translate(0, 150)
        ctx.rotate(angle)
        roundedRect(ctx, -75, -310, 150, 220, 16)
        ctx.fillStyle = '#1a1446'
        ctx.fill()
        ctx.stroke()
        ctx.translate(0, -200)
        drawStarShape(ctx, 4, 40, 14)
        ctx.stroke()
        ctx.restore()
      }
    },
  },
  {
    name: 'The Perfectionist',
    lines: ['99% is just', 'another word for zero'],
    score: ({ total }) => (total.achievements ?? 0) / 500,
    drawSymbol: ctx => {
      drawStarShape(ctx, 5, 165, 70)
      ctx.stroke()
      drawStarShape(ctx, 5, 95, 40)
      ctx.stroke()
    },
  },
  {
    name: 'The Treasure Hunter',
    lines: ['If it is free,', 'it is already claimed'],
    score: ({ total }) => (total.freeGames ?? 0) / 20,
    drawSymbol: ctx => {
      ctx.beginPath()
      ctx.moveTo(-90, -110)
      ctx.lineTo(90, -110)
      ctx.lineTo(160, -30)
      ctx.lineTo(0, 150)
      ctx.lineTo(-160, -30)
      ctx.closePath()
      ctx.moveTo(-160, -30)
      ctx.lineTo(160, -30)
      ctx.moveTo(-90, -110)
      ctx.lineTo(-50, -30)
      ctx.lineTo(0, 150)
      ctx.lineTo(50, -30)
      ctx.lineTo(90, -110)
      ctx.stroke()
    },
  },
  {
    name: 'The Loyalist',
    lines: ['Many games in the library,', 'one in the heart'],
    score: ({ top, total }) => (top.idleSecs[0].counts.idleSecs ?? 0) / (total.idleSecs || 1) / 0.5,
    drawSymbol: ctx => {
      ctx.beginPath()
      ctx.moveTo(0, 150)
      ctx.bezierCurveTo(-240, -20, -150, -190, 0, -70)
      ctx.bezierCurveTo(150, -190, 240, -20, 0, 150)
      ctx.stroke()
      drawStarShape(ctx, 8, 46, 18)
      ctx.stroke()
    },
  },
  {
    name: 'The Explorer',
    lines: ['Every game deserves', 'a little attention'],
    score: ({ gameCount }) => (gameCount ?? 0) / 100,
    drawSymbol: ctx => {
      ctx.beginPath()
      ctx.arc(0, 0, 160, 0, Math.PI * 2)
      ctx.moveTo(130, 0)
      ctx.arc(0, 0, 130, 0, Math.PI * 2)
      ctx.stroke()
      drawStarShape(ctx, 4, 120, 26)
      ctx.stroke()
      drawStarShape(ctx, 4, 70, 26, Math.PI / 4)
      ctx.stroke()
    },
  },
  {
    name: 'The Night Watch',
    lines: ['The computer sleeps', 'when Steam does'],
    score: ({ daily }) => (daily?.streak.days ?? 0) / 60,
    drawSymbol: ctx => {
      ctx.beginPath()
      ctx.arc(0, 0, 150, 0.5, Math.PI * 2 - 0.5)
      ctx.arc(70, 0, 95, Math.PI * 2 - 0.9, 0.9, true)
      ctx.closePath()
      ctx.stroke()
      ctx.save()
      ctx.translate(95, 0)
      drawStarShape(ctx, 4, 46, 14)
      ctx.stroke()
      ctx.restore()
    },
  },
]

// A fortune teller's card with the kind of idler this year's numbers point to
export const typeCard: RecapCard = {
  id: 'type',
  glow: '#7a5cff',
  isShown: ({ top }) => top.idleSecs.length > 0,
  draw: (ctx, data, time) => {
    const type = TYPES.reduce((best, other) =>
      other.score(data) > best.score(data) ? other : best,
    )
    fillBackground(ctx, [
      [0, '#0b0826'],
      [0.5, '#2a1a63'],
      [1, '#0b0826'],
    ])
    drawStars(ctx, time, { count: 180, seed: 61 })
    drawGlow(ctx, CENTER_X, CENTER_Y, 820, '150 110 255', 0.5)
    withAlpha(ctx, ease(time, 0.2, 0.7), () =>
      drawText(ctx, 'The cards say you are', CENTER_X, 262, {
        size: 52,
        weight: 600,
        align: 'center',
        color: '#d9ccff',
      }),
    )

    // Turns over once, from its back to its front
    const turn = ease(time, 0.6, 1.4)
    const flip = Math.cos(Math.PI * (1 - turn))
    const isFront = flip > 0
    ctx.save()
    ctx.translate(CENTER_X, 1010 + Math.sin(time * 1.3) * 8)
    ctx.scale(Math.max(0.02, Math.abs(flip)), mix(0.8, 1, ease(time, 0.1, 0.7)))
    ctx.translate(-CENTER_X, -1010)
    const paper = ctx.createLinearGradient(0, 320, 0, 1700)
    paper.addColorStop(0, '#1d1650')
    paper.addColorStop(1, '#120c36')
    ctx.fillStyle = paper
    roundedRect(ctx, 130, 330, 820, 1360, 48)
    ctx.fill()
    ctx.strokeStyle = GOLD
    ctx.lineWidth = 8
    roundedRect(ctx, 156, 356, 768, 1308, 34)
    ctx.stroke()
    ctx.lineWidth = 3
    roundedRect(ctx, 176, 376, 728, 1268, 24)
    ctx.stroke()

    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    around(ctx, CENTER_X, isFront ? CENTER_Y : 1010, { angle: time * 0.08 }, () => {
      for (let i = 0; i < 48; i++) {
        const angle = (i * Math.PI) / 24
        const from = 238
        const to = i % 4 === 0 ? 336 : i % 2 === 0 ? 300 : 272
        ctx.beginPath()
        ctx.moveTo(Math.cos(angle) * from, Math.sin(angle) * from)
        ctx.lineTo(Math.cos(angle) * to, Math.sin(angle) * to)
        ctx.stroke()
      }
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.arc(0, 0, 220, 0, Math.PI * 2)
      ctx.stroke()
    })
    if (isFront) {
      around(ctx, CENTER_X, CENTER_Y, { scale: pop(time, 1.5, 0.7) }, () => {
        ctx.lineWidth = 8
        type.drawSymbol(ctx)
      })
      drawText(ctx, type.name, CENTER_X, 1360, {
        size: 84,
        font: 'cinzelDecorative',
        align: 'center',
        color: GOLD,
        maxWidth: 660,
      })
      type.lines.forEach((line, index) =>
        drawText(ctx, line, CENTER_X, 1465 + index * 62, {
          size: 46,
          weight: 600,
          align: 'center',
          color: '#efe6ff',
          maxWidth: 660,
        }),
      )
    }
    ctx.restore()
  },
}
