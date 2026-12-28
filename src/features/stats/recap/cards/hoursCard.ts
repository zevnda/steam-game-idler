import type { RecapCard } from '../cards'
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  clamp,
  drawGlow,
  drawStars,
  drawText,
  ease,
  fillBackground,
  formatNumber,
  mix,
  plural,
  randomFrom,
  withAlpha,
} from '../canvas'
import { MIN_IDLE_SECS } from '../recapData'

const HORIZON = 1180
const CENTER_X = CARD_WIDTH / 2
const SUN_RADIUS = 290

// A synthwave sunset that never ends
export const hoursCard: RecapCard = {
  id: 'hours',
  glow: '#ff3d8b',
  isShown: ({ total }) => (total.idleSecs ?? 0) >= MIN_IDLE_SECS,
  draw: (ctx, { total, daily }, time) => {
    fillBackground(ctx, [
      [0, '#120638'],
      [0.32, '#5a1277'],
      [0.52, '#f0387a'],
      [0.615, '#ffb45c'],
    ])
    drawStars(ctx, time, { count: 130, seed: 5, bottom: 700 })

    const sunY = mix(HORIZON + SUN_RADIUS, 1000, ease(time, 0, 1.6))
    drawGlow(ctx, CENTER_X, sunY, 760, '255 150 90', 0.6)
    ctx.save()
    // Cut into stripes that get thicker towards the bottom
    ctx.beginPath()
    ctx.rect(0, 0, CARD_WIDTH, sunY - 40)
    for (let i = 0; i < 9; i++) {
      const y = sunY - 40 + i * 42
      ctx.rect(0, y + 5 + i * 2.6, CARD_WIDTH, 42 - 5 - i * 2.6)
    }
    ctx.clip()
    const sun = ctx.createLinearGradient(0, sunY - SUN_RADIUS, 0, sunY + SUN_RADIUS)
    sun.addColorStop(0, '#fff3a0')
    sun.addColorStop(0.5, '#ff9a4a')
    sun.addColorStop(1, '#ff2f86')
    ctx.fillStyle = sun
    ctx.beginPath()
    ctx.arc(CENTER_X, sunY, SUN_RADIUS, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    // Mountains
    for (const [seed, height, color] of [
      [3, 210, '#5d1380'],
      [8, 130, '#2c0a57'],
    ] as const) {
      const random = randomFrom(seed)
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(0, HORIZON)
      for (let x = 0; x <= CARD_WIDTH + 90; x += 90) {
        // Lower in the middle, to leave the sun in view
        const side = Math.abs(x - CENTER_X) / CENTER_X
        ctx.lineTo(x, HORIZON - height * (0.25 + side * 0.9) * (0.35 + random() * 0.65))
      }
      ctx.lineTo(CARD_WIDTH, HORIZON)
      ctx.fill()
    }

    // The ground
    const ground = ctx.createLinearGradient(0, HORIZON, 0, CARD_HEIGHT)
    ground.addColorStop(0, '#3c0d6b')
    ground.addColorStop(1, '#0a0322')
    ctx.fillStyle = ground
    ctx.fillRect(0, HORIZON, CARD_WIDTH, CARD_HEIGHT - HORIZON)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, HORIZON, CARD_WIDTH, CARD_HEIGHT - HORIZON)
    ctx.clip()
    ctx.strokeStyle = '#ff4fd0'
    ctx.lineWidth = 3
    for (let i = -14; i <= 14; i++) {
      ctx.globalAlpha = 0.6
      ctx.beginPath()
      ctx.moveTo(CENTER_X + i * 42, HORIZON)
      ctx.lineTo(CENTER_X + i * 330, CARD_HEIGHT)
      ctx.stroke()
    }
    for (let i = 0; i < 14; i++) {
      const depth = ((i + time * 1.4) % 14) / 14
      const y = HORIZON + depth ** 2.6 * (CARD_HEIGHT - HORIZON)
      ctx.globalAlpha = clamp(depth * 2) * 0.8
      ctx.lineWidth = 1 + depth * 5
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(CARD_WIDTH, y)
      ctx.stroke()
    }
    ctx.restore()
    ctx.fillStyle = '#ffd9f4'
    ctx.fillRect(0, HORIZON - 3, CARD_WIDTH, 6)

    const hours = (total.idleSecs ?? 0) / 3600
    const counted = hours * ease(time, 0.5, 2)
    withAlpha(ctx, ease(time, 0.3, 0.6), () => {
      drawText(ctx, 'YOU IDLED FOR', CENTER_X, 300, {
        size: 54,
        font: 'orbitron',
        weight: 800,
        align: 'center',
        color: '#ffc6ec',
      })
      const number = formatNumber(counted, hours < 10 ? 1 : 0)
      const options = { size: 250, font: 'audiowide', weight: 400, align: 'center' } as const
      drawText(ctx, number, CENTER_X + 8, 548, { ...options, color: '#00e5ff', maxWidth: 940 })
      const chrome = ctx.createLinearGradient(0, 360, 0, 550)
      chrome.addColorStop(0, '#ffffff')
      chrome.addColorStop(0.5, '#ffd1f0')
      chrome.addColorStop(0.52, '#ff7ad0')
      chrome.addColorStop(1, '#fff2fb')
      drawText(ctx, number, CENTER_X, 540, { ...options, color: chrome, maxWidth: 940 })
      drawText(ctx, 'HOURS', CENTER_X, 640, {
        size: 72,
        font: 'orbitron',
        weight: 800,
        align: 'center',
      })
    })
    const days = hours / 24
    if (days < 1) return
    withAlpha(ctx, ease(time, 2, 0.8), () => {
      const roundedDays = Math.round(days)
      drawText(ctx, `That's ${formatNumber(roundedDays)} full`, CENTER_X, 1420, {
        size: 74,
        align: 'center',
      })
      drawText(ctx, `${plural(roundedDays, 'day')} of playtime`, CENTER_X, 1508, {
        size: 74,
        align: 'center',
      })
    })
    if (!daily) return
    const { activeDays } = daily
    withAlpha(ctx, ease(time, 2.8, 0.8), () =>
      drawText(
        ctx,
        `${days > activeDays ? 'squeezed into' : 'spread over'} ${formatNumber(activeDays)} real ${plural(activeDays, 'one')}`,
        CENTER_X,
        1610,
        {
          size: 50,
          weight: 600,
          align: 'center',
          color: '#ff9be4',
        },
      ),
    )
  },
}
