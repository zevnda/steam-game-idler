import type { RecapCard } from '../cards'
import {
  around,
  CARD_HEIGHT,
  CARD_WIDTH,
  clamp,
  drawCover,
  drawStarShape,
  drawSticker,
  drawText,
  drawTruncated,
  ease,
  formatNumber,
  mix,
  plural,
  pop,
  roundedRect,
  withAlpha,
} from '../canvas'

const CENTER_X = CARD_WIDTH / 2
const BURST_Y = 640
const INK = '#17102b'

// A comic book panel
export const achievementsCard: RecapCard = {
  id: 'achievements',
  glow: '#b06bff',
  isShown: ({ total }) => (total.achievements ?? 0) > 0,
  draw: (ctx, { total, top, headers, monthSecs }, time) => {
    ctx.fillStyle = '#8b5cf6'
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
    // Printed dots, bigger away from the middle
    ctx.fillStyle = '#6d3fe0'
    for (let row = 0; row * 38 < CARD_HEIGHT + 38; row++) {
      for (let column = 0; column * 44 < CARD_WIDTH + 44; column++) {
        const x = column * 44 + (row % 2) * 22
        const y = row * 38
        const distance = Math.hypot(x - CENTER_X, y - BURST_Y) / 1100
        const radius = clamp(distance + 0.06 * Math.sin(time * 1.6 - distance * 9)) * 21
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // Further down when there's no list of games to leave room for
    const hasGames = top.achievements.length > 0
    ctx.translate(0, hasGames ? 0 : 200)
    const burst = pop(time, 0.15, 0.6)
    around(ctx, CENTER_X, BURST_Y, { angle: time * 0.05, scale: burst }, () => {
      for (const [size, color] of [
        [1.07, INK],
        [1, '#ffe14d'],
        [0.8, '#fff7c9'],
      ] as const) {
        drawStarShape(ctx, 18, 540 * size, 410 * size)
        ctx.fillStyle = color
        ctx.fill()
      }
    })
    const count = total.achievements ?? 0
    around(ctx, CENTER_X, BURST_Y, { angle: -0.08, scale: pop(time, 0.35, 0.6) }, () => {
      drawSticker(ctx, formatNumber(Math.round(count * ease(time, 0.4, 1.6))), 0, 50, {
        size: 300,
        font: 'bungee',
        weight: 400,
        align: 'center',
        color: '#ff3d81',
        edge: INK,
        edgeWidth: 14,
        shadow: 24,
        maxWidth: 720,
      })
    })
    around(ctx, CENTER_X, 990, { angle: -0.03, scale: pop(time, 0.8, 0.5) }, () => {
      ctx.fillStyle = INK
      ctx.fillRect(-440 + 14, -74 + 14, 880, 148)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(-440, -74, 880, 148)
      ctx.strokeStyle = INK
      ctx.lineWidth = 10
      ctx.strokeRect(-440, -74, 880, 148)
      drawText(ctx, `${plural(count, 'ACHIEVEMENT')} UNLOCKED!`, 0, 24, {
        size: 66,
        font: 'bungee',
        weight: 400,
        align: 'center',
        color: INK,
        maxWidth: 820,
      })
    })

    const months = monthSecs.filter(secs => secs > 0).length
    if (!hasGames && months > 1 && count >= months) {
      withAlpha(ctx, ease(time, 1.6, 0.6), () => {
        ctx.fillStyle = INK
        roundedRect(ctx, 170, 1190, CARD_WIDTH - 340, 130, 65)
        ctx.fill()
        const average = formatNumber(Math.round(count / months))
        drawText(ctx, `About ${average} every month`, CENTER_X, 1273, {
          size: 52,
          align: 'center',
          color: '#ffe14d',
          maxWidth: 660,
        })
      })
    }

    top.achievements.slice(0, 3).forEach((game, index) => {
      const arrive = ease(time, 1.4 + index * 0.3, 0.5)
      const y = 1160 + index * 196
      withAlpha(ctx, arrive, () => {
        ctx.save()
        ctx.translate(mix(CARD_WIDTH, 0, arrive), 0)
        ctx.fillStyle = INK
        roundedRect(ctx, 84 + 12, y + 12, CARD_WIDTH - 168, 170, 22)
        ctx.fill()
        ctx.fillStyle = ['#4de1ff', '#ff9fd0', '#8dffb0'][index]
        roundedRect(ctx, 84, y, CARD_WIDTH - 168, 170, 22)
        ctx.fill()
        ctx.strokeStyle = INK
        ctx.lineWidth = 8
        ctx.stroke()
        const image = headers.get(game.appId)
        if (image) drawCover(ctx, image, 108, y + 24, 262, 122, 12)
        drawTruncated(ctx, game.name, 402, y + 76, { size: 42, color: INK, maxWidth: 560 })
        const unlocked = game.counts.achievements ?? 0
        drawText(ctx, `${formatNumber(unlocked)} unlocked`, 402, y + 130, {
          size: 40,
          weight: 600,
          color: INK,
        })
        ctx.restore()
      })
    })
  },
}
