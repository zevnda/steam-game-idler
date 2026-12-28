import type { HistoryCounts } from '../../types'
import type { RecapCard } from '../cards'
import {
  CARD_WIDTH,
  drawGlow,
  drawStars,
  drawText,
  ease,
  fillBackground,
  formatNumber,
  mix,
  plural,
  roundedRect,
  withAlpha,
} from '../canvas'

const DONE_BY_PRO: { count: keyof HistoryCounts; what: (count: number) => string }[] = [
  { count: 'autoFreeGames', what: count => `free ${plural(count, 'game')} claimed` },
  { count: 'autoCards', what: count => `${plural(count, 'card')} farmed` },
  { count: 'gamesRotated', what: count => `${plural(count, 'game')} rotated` },
  { count: 'autoAchievements', what: count => `new ${plural(count, 'achievement')} caught` },
  { count: 'dupesListed', what: count => `${plural(count, 'duplicate')} listed` },
  { count: 'autoBoosters', what: count => `booster ${plural(count, 'pack')} made` },
]
// As many as fit
const MAX_ROWS = 5
const AURORAS = [
  { y: 520, color: '80 255 190', speed: 0.5, phase: 0 },
  { y: 640, color: '120 130 255', speed: 0.36, phase: 2 },
  { y: 760, color: '255 90 220', speed: 0.44, phase: 4 },
]

// What PRO did by itself, under the northern lights
export const proCard: RecapCard = {
  id: 'pro',
  glow: '#c74dff',
  isShown: ({ total }) => DONE_BY_PRO.some(({ count }) => (total[count] ?? 0) > 0),
  draw: (ctx, { total }, time) => {
    fillBackground(ctx, [
      [0, '#04061a'],
      [0.5, '#160c3f'],
      [1, '#2a0b45'],
    ])
    drawStars(ctx, time, { count: 200, seed: 41 })
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const { y, color, speed, phase } of AURORAS) {
      for (let x = 0; x < CARD_WIDTH; x += 5) {
        const wave =
          Math.sin(x * 0.006 + time * speed + phase) * 90 +
          Math.sin(x * 0.013 - time * speed * 1.4) * 36
        const height = 420 + Math.sin(x * 0.02 + time + phase) * 90
        const light = ctx.createLinearGradient(0, y + wave - height, 0, y + wave + 60)
        light.addColorStop(0, `rgb(${color} / 0)`)
        light.addColorStop(0.8, `rgb(${color} / 0.26)`)
        light.addColorStop(1, `rgb(${color} / 0)`)
        ctx.fillStyle = light
        ctx.fillRect(x, y + wave - height, 5, height + 60)
      }
    }
    ctx.restore()
    drawGlow(ctx, 900, 1800, 800, '255 60 200', 0.35)

    withAlpha(ctx, ease(time, 0.2, 0.7), () => {
      drawText(ctx, 'While you were', 84, 330, { size: 92 })
      drawText(ctx, 'away...', 84, 436, { size: 92 })
      const label = ctx.createLinearGradient(84, 0, 700, 0)
      label.addColorStop(0, '#7dffcb')
      label.addColorStop(0.5, '#a9a0ff')
      label.addColorStop(1, '#ff8ae6')
      drawText(ctx, 'PRO KEPT GOING', 84, 520, {
        size: 48,
        font: 'orbitron',
        weight: 800,
        color: label,
      })
    })

    const done = DONE_BY_PRO.filter(({ count }) => (total[count] ?? 0) > 0).slice(0, MAX_ROWS)
    const rowHeight = 196
    const top = 640 + ((MAX_ROWS - done.length) * (rowHeight + 24)) / 2
    done.forEach(({ count, what }, index) => {
      const value = total[count] ?? 0
      const start = 0.8 + index * 0.3
      const arrive = ease(time, start, 0.6)
      const y = top + index * (rowHeight + 24) + mix(70, 0, arrive)
      withAlpha(ctx, arrive, () => {
        roundedRect(ctx, 84, y, CARD_WIDTH - 168, rowHeight, 40)
        ctx.fillStyle = 'rgb(12 8 44 / 0.62)'
        ctx.fill()
        const edge = ctx.createLinearGradient(84, 0, CARD_WIDTH - 84, 0)
        edge.addColorStop(0, `hsl(${155 + index * 38} 90% 70% / 0.9)`)
        edge.addColorStop(1, `hsl(${215 + index * 38} 90% 70% / 0.25)`)
        ctx.strokeStyle = edge
        ctx.lineWidth = 4
        ctx.stroke()
        const number = formatNumber(Math.round(value * ease(time, start, 1.3)))
        const width = drawText(ctx, number, 132, y + 130, {
          size: 100,
          font: 'orbitron',
          weight: 800,
          color: `hsl(${155 + index * 38} 95% 80%)`,
          maxWidth: 420,
        })
        drawText(ctx, what(value), 132 + width + 34, y + 124, {
          size: 48,
          weight: 600,
          maxWidth: CARD_WIDTH - 84 - 48 - (132 + width + 34),
        })
      })
    })
  },
}
