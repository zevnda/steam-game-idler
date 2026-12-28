import type { RecapCard } from '../cards'
import {
  around,
  CARD_HEIGHT,
  CARD_WIDTH,
  drawCover,
  drawLogo,
  drawStarShape,
  drawSticker,
  drawText,
  drawTruncated,
  ease,
  fillBackground,
  formatNumber,
  mix,
  plural,
  pop,
  roundedRect,
  withAlpha,
} from '../canvas'

const CENTER_X = CARD_WIDTH / 2
const FOIL = ['#ff5f8f', '#ffb84d', '#f7ff6b', '#5dffb0', '#4dc9ff', '#a77bff', '#ff5f8f']
const SIZE = { width: 380, height: 540 }

// A hand of shiny trading cards
export const cardsCard: RecapCard = {
  id: 'cards',
  glow: '#ff7a3d',
  isShown: ({ total }) => (total.cards ?? 0) > 0,
  draw: (ctx, { total, top, headers }, time) => {
    fillBackground(
      ctx,
      [
        [0, '#ff4d6d'],
        [0.5, '#ff8a3c'],
        [1, '#ffc93c'],
      ],
      600,
    )
    // Rays turning slowly behind the hand
    around(ctx, CENTER_X, 1130, { angle: time * 0.12 }, () => {
      ctx.fillStyle = 'rgb(255 255 255 / 0.13)'
      for (let i = 0; i < 16; i++) {
        const angle = (i * Math.PI) / 8
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.arc(0, 0, 1700, angle, angle + Math.PI / 16)
        ctx.fill()
      }
    })

    const cards = total.cards ?? 0
    const appear = pop(time, 0.2, 0.7)
    around(ctx, CENTER_X, 440, { angle: -0.05, scale: appear }, () => {
      drawSticker(ctx, formatNumber(Math.round(cards * ease(time, 0.3, 1.6))), 0, 0, {
        size: 270,
        font: 'bungee',
        weight: 400,
        align: 'center',
        edge: '#3b0a3f',
        edgeWidth: 16,
        shadow: 20,
        maxWidth: 900,
      })
      drawSticker(ctx, `${plural(cards, 'CARD')} FARMED`, 0, 116, {
        size: 82,
        font: 'bungee',
        weight: 400,
        align: 'center',
        color: '#fff36b',
        edge: '#3b0a3f',
        edgeWidth: 11,
        shadow: 10,
        maxWidth: 900,
      })
    })

    // Fanned out from a point below them, so the best one ends up on top in the middle
    // Face down if it isn't known which games they're from
    const isKnown = top.cards.length > 0
    const games = isKnown ? top.cards : Array.from({ length: 5 }, () => null)
    const order = games.map((_, index) => index).reverse()
    for (const index of order) {
      const side = index === 0 ? 0 : Math.ceil(index / 2) * (index % 2 === 1 ? -1 : 1)
      const spread = ease(time, 0.9 + index * 0.08, 0.9)
      const angle = side * 0.23 * spread + Math.sin(time * 1.2 + index) * 0.012
      const pivotY = 1960
      ctx.save()
      ctx.translate(CENTER_X, pivotY)
      ctx.rotate(angle)
      ctx.translate(0, mix(900, 0, ease(time, 0.6 + index * 0.06, 0.8)) - 900)
      const { width, height } = SIZE
      // Its shadow. A blurred one is slow to draw this often.
      ctx.fillStyle = 'rgb(70 0 40 / 0.22)'
      for (const grow of [26, 14]) {
        roundedRect(
          ctx,
          -width / 2 - grow,
          -height / 2 - grow + 16,
          width + grow * 2,
          height + grow * 2,
          44,
        )
        ctx.fill()
      }
      const foil = ctx.createLinearGradient(-width / 2, -height / 2, width / 2, height / 2)
      const slide = (time * 0.12 + index * 0.17) % 1
      FOIL.forEach((color, i) => foil.addColorStop((i + slide) / FOIL.length, color))
      ctx.fillStyle = foil
      roundedRect(ctx, -width / 2, -height / 2, width, height, 30)
      ctx.fill()
      ctx.fillStyle = '#1b1033'
      roundedRect(ctx, -width / 2 + 16, -height / 2 + 16, width - 32, height - 32, 18)
      ctx.fill()
      const game = games[index]
      if (game) {
        const image = headers.get(game.appId)
        if (image) drawCover(ctx, image, -width / 2 + 28, -height / 2 + 28, width - 56, 330, 12)
        drawTruncated(ctx, game.name, 0, height / 2 - 118, {
          size: 34,
          align: 'center',
          maxWidth: width - 70,
        })
        const count = game.counts.cards ?? 0
        drawText(ctx, `${formatNumber(count)} ${plural(count, 'card')}`, 0, height / 2 - 56, {
          size: 44,
          align: 'center',
          color: '#ffd24d',
        })
      } else {
        ctx.strokeStyle = 'rgb(255 210 77 / 0.55)'
        ctx.lineWidth = 5
        roundedRect(ctx, -width / 2 + 40, -height / 2 + 40, width - 80, height - 80, 14)
        ctx.stroke()
        drawStarShape(ctx, 12, 128, 100)
        ctx.stroke()
        drawLogo(ctx, -62, -62, 124, '#ffd24d')
      }
      // The rainbow sheen moves with the light
      ctx.globalCompositeOperation = 'overlay'
      ctx.globalAlpha = 0.5
      const sheen = ctx.createLinearGradient(-width, -height, width, height)
      const at = 0.5 + 0.45 * Math.sin(time * 0.9 + index * 0.8)
      sheen.addColorStop(Math.max(0, at - 0.2), 'rgb(255 255 255 / 0)')
      sheen.addColorStop(at, 'rgb(255 255 255 / 0.9)')
      sheen.addColorStop(Math.min(1, at + 0.2), 'rgb(120 220 255 / 0)')
      ctx.fillStyle = sheen
      roundedRect(ctx, -width / 2, -height / 2, width, height, 30)
      ctx.fill()
      ctx.restore()
    }

    const badges = total.badges ?? 0
    if (badges === 0) return
    withAlpha(ctx, ease(time, 2.2, 0.6), () => {
      ctx.fillStyle = '#3b0a3f'
      roundedRect(ctx, 130, 1600, CARD_WIDTH - 260, 120, 60)
      ctx.fill()
      drawText(
        ctx,
        `+ ${formatNumber(badges)} ${plural(badges, 'badge level')} crafted`,
        CENTER_X,
        1678,
        { size: 50, align: 'center', color: '#fff36b', maxWidth: 760 },
      )
    })
    ctx.fillStyle = `rgb(255 255 255 / ${1 - ease(time, 0, 0.35)})`
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
  },
}
