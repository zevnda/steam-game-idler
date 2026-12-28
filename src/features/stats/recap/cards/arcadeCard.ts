import type { Context } from '../canvas'
import type { RecapCard } from '../cards'
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  drawCover,
  drawGlow,
  drawStars,
  drawText,
  drawTruncated,
  ease,
  formatHours,
  mix,
  withAlpha,
} from '../canvas'

const CENTER_X = CARD_WIDTH / 2
const RANKS = [
  ['1ST', '#ffe14d'],
  ['2ND', '#5ef0ff'],
  ['3RD', '#ff6bd6'],
  ['4TH', '#7dff8a'],
  ['5TH', '#ff9d5c'],
]
const INVADERS = [
  [
    '  #     #  ',
    '   #   #   ',
    '  #######  ',
    ' ## ### ## ',
    '###########',
    '# ####### #',
    '# #     # #',
    '   ## ##   ',
  ],
  [
    '    ###    ',
    ' ######### ',
    '###########',
    '###  #  ###',
    '###########',
    '  ## # ##  ',
    ' ##     ## ',
    '  ##   ##  ',
  ],
]

const drawInvader = (ctx: Context, x: number, y: number, kind: number, color: string) => {
  ctx.fillStyle = color
  INVADERS[kind].forEach((row, rowIndex) =>
    [...row].forEach((pixel, column) => {
      if (pixel === '#') ctx.fillRect(x + column * 8, y + rowIndex * 8, 8, 8)
    }),
  )
}

// An arcade machine's high scores
export const arcadeCard: RecapCard = {
  id: 'topgames',
  glow: '#22d3ee',
  isShown: ({ top }) => top.idleSecs.length > 0,
  draw: (ctx, { top, year, headers }, time) => {
    ctx.fillStyle = '#05060f'
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
    drawStars(ctx, time, { count: 120, seed: 21 })
    drawGlow(ctx, CENTER_X, 260, 760, '50 80 255', 0.4)
    drawGlow(ctx, CENTER_X, CARD_HEIGHT, 700, '255 40 160', 0.35)

    // They march in steps rather than glide
    const step = Math.floor(time * 2)
    const march = Math.abs((step % 12) - 6) * 14 - 42
    for (let i = 0; i < 7; i++) {
      drawInvader(ctx, 106 + i * 128 + march, 190 + (step % 2) * 8, i % 2, RANKS[i % 5][1])
    }

    drawText(ctx, 'HIGH SCORES', CENTER_X, 440, {
      size: 124,
      font: 'silkscreen',
      weight: 400,
      align: 'center',
      color: '#ffe14d',
      maxWidth: 940,
    })
    drawText(ctx, `MOST IDLED OF ${year}`, CENTER_X, 510, {
      size: 44,
      font: 'silkscreen',
      weight: 400,
      align: 'center',
      color: '#5ef0ff',
      maxWidth: 940,
    })

    top.idleSecs.forEach((game, index) => {
      const [rank, color] = RANKS[index]
      const arrive = ease(time, 0.5 + index * 0.28, 0.5)
      const y = 590 + index * 222
      withAlpha(ctx, arrive, () => {
        ctx.save()
        ctx.translate(mix(300, 0, arrive), 0)
        ctx.fillStyle = 'rgb(255 255 255 / 0.05)'
        ctx.fillRect(70, y, 940, 190)
        ctx.fillStyle = color
        ctx.fillRect(70, y, 12, 190)
        drawText(ctx, rank, 172, y + 116, {
          size: 62,
          font: 'silkscreen',
          weight: 400,
          align: 'center',
          color,
        })
        const image = headers.get(game.appId)
        ctx.fillRect(262, y + 25, 306, 140)
        if (image) drawCover(ctx, image, 268, y + 31, 294, 128)
        drawTruncated(ctx, game.name.toUpperCase(), 602, y + 82, {
          size: 32,
          font: 'silkscreen',
          weight: 400,
          maxWidth: 396,
        })
        drawText(ctx, `${formatHours(game.counts.idleSecs ?? 0)} HRS`, 602, y + 146, {
          size: 52,
          font: 'silkscreen',
          weight: 400,
          color,
          maxWidth: 388,
        })
        ctx.restore()
      })
    })

    // Blinks, but is always there in the saved picture
    if (time % 1.2 < 0.8) {
      drawText(ctx, `INSERT COIN FOR ${year + 1}`, CENTER_X, 1772, {
        size: 48,
        font: 'silkscreen',
        weight: 400,
        align: 'center',
        maxWidth: 940,
      })
    }

    // An old screen's lines
    ctx.fillStyle = 'rgb(0 0 0 / 0.22)'
    for (let y = 0; y < CARD_HEIGHT; y += 8) ctx.fillRect(0, y, CARD_WIDTH, 3)
  },
}
