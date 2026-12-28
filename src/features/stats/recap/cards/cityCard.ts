import type { RecapCard } from '../cards'
import { dayKey } from '../../utils/periods'
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  drawGlow,
  drawStars,
  drawText,
  ease,
  fillBackground,
  formatHours,
  formatNumber,
  mix,
  plural,
  randomFrom,
  withAlpha,
} from '../canvas'
import { MIN_IDLE_SECS } from '../recapData'

const CENTER_X = CARD_WIDTH / 2
const GROUND = 1500
const BUILDING_WIDTH = 82
const WINDOW = { width: 14, height: 30, gapX: 5, gapY: 14, perRow: 4 }
const FACADES = ['#1d2a5c', '#24306b', '#1a2450']

const formatDate = (date: Date) =>
  date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// A city with a building for each month and a window for each day, lit if SGI was on. Without the days,
// each building is lit up as far as its month got.
export const cityCard: RecapCard = {
  id: 'activedays',
  glow: '#3f6bff',
  isShown: ({ total }) => (total.idleSecs ?? 0) >= MIN_IDLE_SECS,
  draw: (ctx, { year, daily, monthSecs }, time) => {
    const mostInMonth = Math.max(...monthSecs)
    const brightest = monthSecs.indexOf(mostInMonth)
    const monthName = (month: number) =>
      new Date(year, month, 1).toLocaleDateString('en-US', { month: 'long' })
    fillBackground(ctx, [
      [0, '#040718'],
      [0.5, '#122163'],
      [0.78, '#54408f'],
      [1, '#0a0f2c'],
    ])
    drawStars(ctx, time, { count: 170, seed: 9, bottom: 1000 })
    drawGlow(ctx, 880, 330, 360, '190 210 255', 0.4)
    // A crescent: a circle, without the part another one covers
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, CARD_WIDTH, CARD_HEIGHT)
    ctx.arc(914, 306, 70, 0, Math.PI * 2, true)
    ctx.clip()
    ctx.fillStyle = '#eef3ff'
    ctx.beginPath()
    ctx.arc(880, 330, 78, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    const heading = daily ? 'The lights were on for' : 'Your brightest month was'
    const count = daily && Math.round(daily.activeDays * ease(time, 0.4, 2.6))
    withAlpha(ctx, ease(time, 0.2, 0.7), () => {
      drawText(ctx, heading, 84, 300, { size: 50, font: 'montserrat', color: '#bccaff' })
      const width = drawText(
        ctx,
        count === null ? monthName(brightest) : formatNumber(count),
        78,
        500,
        {
          size: count === null ? 150 : 220,
          font: 'montserrat',
          color: '#ffd98a',
          maxWidth: 660,
        },
      )
      if (daily) {
        drawText(ctx, plural(daily.activeDays, 'day'), 104 + width, 500, {
          size: 84,
          font: 'montserrat',
        })
      }
    })

    // A second row of buildings far behind
    const random = randomFrom(31)
    ctx.fillStyle = '#141d4d'
    for (let x = -20; x < CARD_WIDTH; x += 70) {
      const height = 420 + random() * 340
      ctx.fillRect(x, GROUND - height, 72, height)
    }

    const most = Math.max(1, ...Object.values(daily?.days ?? {}).map(day => day.idleSecs ?? 0))
    const columnWidth = (CARD_WIDTH - 48) / 12
    for (let month = 1; month <= 12; month++) {
      const inMonth = new Date(year, month, 0).getDate()
      const x = 24 + (month - 1) * columnWidth + (columnWidth - BUILDING_WIDTH) / 2
      const height = 440 + ((month * 37) % 5) * 34
      const rise = ease(time, 0.1 + month * 0.05, 0.8)
      const top = GROUND - height * rise
      ctx.fillStyle = FACADES[month % 3]
      ctx.fillRect(x, top, BUILDING_WIDTH, GROUND - top)
      if (month % 3 === 0) ctx.fillRect(x + BUILDING_WIDTH / 2 - 3, top - 58, 6, 58)
      if (month % 3 === 1) ctx.fillRect(x + 14, top - 24, BUILDING_WIDTH - 28, 24)
      for (let day = 1; day <= inMonth; day++) {
        const column = (day - 1) % WINDOW.perRow
        const row = Math.floor((day - 1) / WINDOW.perRow)
        const left =
          x +
          (BUILDING_WIDTH - WINDOW.perRow * WINDOW.width - (WINDOW.perRow - 1) * WINDOW.gapX) / 2 +
          column * (WINDOW.width + WINDOW.gapX)
        const windowTop = top + 30 + row * (WINDOW.height + WINDOW.gapY)
        // How bright, from 0 to 1. With only the month known, its share of the best month fills the
        // building from the ground up instead.
        const share = monthSecs[month - 1] / mostInMonth
        const brightness = daily
          ? Math.sqrt((daily.days[dayKey(year, month, day)]?.idleSecs ?? 0) / most)
          : Number(inMonth - day < Math.ceil(share * inMonth)) * 0.8
        // They come on one after another, through the year
        const lit = ease(time, 0.9 + ((month - 1) * 31 + day) * 0.0055, 0.25)
        ctx.fillStyle = 'rgb(8 12 40 / 0.75)'
        ctx.fillRect(left, windowTop, WINDOW.width, WINDOW.height)
        if (brightness === 0 || lit === 0) continue
        const strength = mix(0.45, 1, brightness)
        ctx.fillStyle = `rgb(255 ${Math.round(mix(170, 226, strength))} ${Math.round(mix(80, 150, strength))} / ${strength * lit})`
        ctx.fillRect(left, windowTop, WINDOW.width, WINDOW.height)
      }
      drawText(
        ctx,
        new Date(year, month - 1, 1).toLocaleDateString('en-US', { month: 'narrow' }),
        x + BUILDING_WIDTH / 2,
        GROUND + 46,
        { size: 30, font: 'montserrat', align: 'center', color: '#bccaff' },
      )
    }
    ctx.fillStyle = '#ffd98a'
    ctx.globalAlpha = 0.5
    ctx.fillRect(0, GROUND, CARD_WIDTH, 3)
    ctx.globalAlpha = 1

    withAlpha(ctx, ease(time, 2.7, 0.7), () => {
      const activeMonths = monthSecs.filter(secs => secs > 0)
      const average = activeMonths.reduce((sum, secs) => sum + secs, 0) / activeMonths.length
      const facts = daily
        ? [
            [
              'Longest streak',
              `${daily.streak.days} ${plural(daily.streak.days, 'day')}`,
              `${formatDate(daily.streak.from)} – ${formatDate(daily.streak.to)}`,
            ],
            [
              'Best day',
              formatDate(daily.bestDay.date),
              `${formatHours(daily.bestDay.idleSecs)} hours`,
            ],
          ]
        : [
            ['That month', `${formatHours(mostInMonth)} hr`, 'of idling'],
            ['Usual month', `${formatHours(average)} hr`, 'on average'],
          ]
      facts.forEach(([label, value, note], index) => {
        const x = index === 0 ? 84 : CENTER_X + 30
        drawText(ctx, label, x, 1625, { size: 32, font: 'montserrat', color: '#bccaff' })
        drawText(ctx, value, x, 1700, { size: 64, font: 'montserrat', maxWidth: 420 })
        drawText(ctx, note, x, 1752, { size: 32, font: 'montserrat', color: '#ffd98a' })
      })
    })
    ctx.fillStyle = `rgb(4 7 24 / ${1 - ease(time, 0, 0.4)})`
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
  },
}
