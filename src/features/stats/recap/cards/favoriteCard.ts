import type { RecapCard } from '../cards'
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  drawCover,
  drawGlow,
  drawText,
  drawTruncated,
  ease,
  fillBackground,
  formatHours,
  formatNumber,
  mix,
  plural,
  pop,
  randomFrom,
  withAlpha,
} from '../canvas'

const CENTER_X = CARD_WIDTH / 2
const GOLD = '#ffd77a'
const POSTER = { width: 600, height: 900, top: 420 }

// Awards night: the most idled game on stage, under the spotlights
export const favoriteCard: RecapCard = {
  id: 'favorite',
  glow: '#f0a93c',
  isShown: ({ top }) => top.idleSecs.length > 0,
  draw: (ctx, { top, poster, headers }, time) => {
    const [game] = top.idleSecs
    fillBackground(ctx, [
      [0, '#1c0508'],
      [0.55, '#5a0d18'],
      [1, '#160306'],
    ])
    // Curtains
    for (let x = 0; x < CARD_WIDTH; x += 90) {
      const fold = ctx.createLinearGradient(x, 0, x + 90, 0)
      fold.addColorStop(0, 'rgb(0 0 0 / 0.45)')
      fold.addColorStop(0.5, 'rgb(255 80 80 / 0.12)')
      fold.addColorStop(1, 'rgb(0 0 0 / 0.45)')
      ctx.fillStyle = fold
      ctx.fillRect(x, 0, 90, 1500)
    }
    ctx.fillStyle = '#120204'
    ctx.beginPath()
    ctx.ellipse(CENTER_X, 1700, 900, 320, 0, 0, Math.PI * 2)
    ctx.fill()

    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const side of [-1, 1]) {
      const sway = Math.sin(time * 0.9 + side) * 70
      const light = ctx.createLinearGradient(0, 0, 0, 1550)
      light.addColorStop(0, 'rgb(255 225 150 / 0.4)')
      light.addColorStop(1, 'rgb(255 225 150 / 0)')
      ctx.fillStyle = light
      ctx.beginPath()
      ctx.moveTo(CENTER_X + side * 560, -60)
      ctx.lineTo(CENTER_X + sway - 380, 1550)
      ctx.lineTo(CENTER_X + sway + 380, 1550)
      ctx.fill()
    }
    ctx.restore()
    drawGlow(ctx, CENTER_X, 870, 720, '255 180 70', 0.55)

    withAlpha(ctx, ease(time, 0.2, 0.7), () => {
      drawText(ctx, 'AND THE WINNER IS', CENTER_X, 240, {
        size: 40,
        weight: 600,
        align: 'center',
        color: '#ffe9bd',
      })
      drawText(ctx, 'Game of the Year', CENTER_X, 340, {
        size: 92,
        font: 'cinzelDecorative',
        align: 'center',
        color: GOLD,
        maxWidth: 960,
      })
    })

    const scale = mix(0.6, 1, pop(time, 0.7, 0.8))
    withAlpha(ctx, ease(time, 0.7, 0.4), () => {
      const { width, height } = POSTER
      ctx.save()
      ctx.translate(CENTER_X, POSTER.top + height / 2)
      ctx.scale(scale, scale)
      const frame = ctx.createLinearGradient(-width / 2, -height / 2, width / 2, height / 2)
      frame.addColorStop(0, '#fff3c4')
      frame.addColorStop(0.35, '#d99a2b')
      frame.addColorStop(0.6, '#ffe9a8')
      frame.addColorStop(1, '#a8660f')
      ctx.fillStyle = frame
      ctx.beginPath()
      ctx.roundRect(-width / 2 - 18, -height / 2 - 18, width + 36, height + 36, 26)
      ctx.fill()
      ctx.fillStyle = '#2a0a0e'
      ctx.fillRect(-width / 2, -height / 2, width, height)
      const art = poster ?? headers.get(game.appId)
      if (art) drawCover(ctx, art, -width / 2, -height / 2, width, height, 12)
      // A shine that passes over it
      const shine = -width * 1.5 + ((time * 420) % (width * 5))
      ctx.beginPath()
      ctx.roundRect(-width / 2, -height / 2, width, height, 12)
      ctx.clip()
      ctx.transform(1, 0, -0.4, 1, 0, 0)
      const gloss = ctx.createLinearGradient(shine, 0, shine + 200, 0)
      gloss.addColorStop(0, 'rgb(255 255 255 / 0)')
      gloss.addColorStop(0.5, 'rgb(255 255 255 / 0.3)')
      gloss.addColorStop(1, 'rgb(255 255 255 / 0)')
      ctx.fillStyle = gloss
      ctx.fillRect(shine, -height, 200, height * 2)
      ctx.restore()
    })

    withAlpha(ctx, ease(time, 1.5, 0.7), () => {
      drawTruncated(ctx, game.name, CENTER_X, 1440, { size: 68, align: 'center', maxWidth: 940 })
      const { cards = 0, achievements = 0 } = game.counts
      const hours = formatHours(game.counts.idleSecs ?? 0)
      const facts = [
        `${hours} hours`,
        cards > 0 && `${formatNumber(cards)} ${plural(cards, 'card')}`,
        achievements > 0 && `${formatNumber(achievements)} ${plural(achievements, 'achievement')}`,
      ].filter(fact => fact !== false)
      drawText(ctx, facts.join('   ★   '), CENTER_X, 1535, {
        size: 46,
        align: 'center',
        color: GOLD,
        maxWidth: 940,
      })
      drawText(ctx, 'would like to thank your electricity bill', CENTER_X, 1640, {
        size: 38,
        weight: 600,
        align: 'center',
        color: '#ffb8a8',
      })
    })

    // Confetti
    const random = randomFrom(77)
    for (let i = 0; i < 90; i++) {
      const start = 0.9 + random() * 0.8
      const x = random() * CARD_WIDTH + Math.sin(time * 1.5 + i) * 26
      const speed = 150 + random() * 210
      const y = ((random() * CARD_HEIGHT + time * speed) % (CARD_HEIGHT + 80)) - 40
      const hue = 36 + random() * 16
      const flip = Math.cos(time * (2 + random() * 4) + i)
      ctx.fillStyle = `hsl(${hue} 95% ${60 + random() * 25}% / ${0.85 * ease(time, start, 0.6)})`
      ctx.fillRect(x, y, 14, 22 * flip)
    }
  },
}
