import type { RecapCard } from '../cards'
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  drawGlow,
  drawLogo,
  drawText,
  ease,
  fillBackground,
  mix,
  randomFrom,
  withAlpha,
} from '../canvas'

const CENTER_X = CARD_WIDTH / 2
const CENTER_Y = 960
const COLORS = ['190 230 255', '255 190 240', '255 255 255', '170 170 255']

// Flying through hyperspace into the year
export const coverCard: RecapCard = {
  id: 'cover',
  glow: '#5b3df0',
  draw: (ctx, { year }, time) => {
    fillBackground(ctx, [
      [0, '#0a0524'],
      [0.5, '#1b0c52'],
      [1, '#07031a'],
    ])
    drawGlow(ctx, CENTER_X, CENTER_Y, 900, '120 70 255', 0.75)
    drawGlow(ctx, CENTER_X, CENTER_Y, 420, '255 120 220', 0.55)

    const random = randomFrom(11)
    ctx.lineCap = 'round'
    for (let i = 0; i < 190; i++) {
      const angle = random() * Math.PI * 2
      const progress = (random() + time * (0.1 + random() * 0.22)) % 1
      const distance = 60 + progress ** 2.4 * 1250
      const length = 6 + progress ** 2 * 230
      const color = COLORS[Math.floor(random() * COLORS.length)]
      ctx.strokeStyle = `rgb(${color} / ${Math.min(1, progress * 1.4)})`
      ctx.lineWidth = 1 + progress * 6
      ctx.beginPath()
      ctx.moveTo(CENTER_X + Math.cos(angle) * distance, CENTER_Y + Math.sin(angle) * distance)
      ctx.lineTo(
        CENTER_X + Math.cos(angle) * (distance + length),
        CENTER_Y + Math.sin(angle) * (distance + length),
      )
      ctx.stroke()
    }
    // Keeps the text readable without hiding the streaks around it
    drawGlow(ctx, CENTER_X, CENTER_Y, 620, '16 6 48', 0.8)

    withAlpha(ctx, ease(time, 0.1, 0.6), () => drawLogo(ctx, CENTER_X - 86, 534, 172, '#ffffff'))
    withAlpha(ctx, ease(time, 0.7, 0.6), () =>
      drawText(ctx, 'YOUR YEAR IN SGI', CENTER_X, 830, {
        size: 56,
        font: 'orbitron',
        weight: 800,
        align: 'center',
      }),
    )

    const arrive = ease(time, 0.25, 0.9)
    withAlpha(ctx, arrive, () => {
      ctx.save()
      ctx.translate(CENTER_X, 1130)
      const scale = mix(3.4, 1, arrive)
      ctx.scale(scale, scale)
      const shake = 9 + 3 * Math.sin(time * 5)
      ctx.globalCompositeOperation = 'lighter'
      const options = { size: 330, font: 'audiowide', weight: 400, align: 'center' } as const
      drawText(ctx, String(year), -shake, 0, { ...options, color: '#00c8ff', maxWidth: 960 })
      drawText(ctx, String(year), shake, 0, { ...options, color: '#ff2f9e', maxWidth: 960 })
      drawText(ctx, String(year), 0, 0, { ...options, color: '#ffffff', maxWidth: 960 })
      ctx.restore()
    })
    withAlpha(ctx, ease(time, 1.5, 0.7), () =>
      drawText(ctx, "Let's rewind", CENTER_X, 1290, {
        size: 60,
        align: 'center',
        weight: 600,
        color: '#d9ccff',
      }),
    )
    ctx.fillStyle = `rgb(255 255 255 / ${1 - ease(time, 0, 0.5)})`
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
  },
}
