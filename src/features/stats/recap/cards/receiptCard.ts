import type { RecapCard } from '../cards'
import {
  CARD_WIDTH,
  drawGlow,
  ease,
  fillBackground,
  formatHours,
  formatNumber,
  mix,
  randomFrom,
  withAlpha,
} from '../canvas'

const PAPER = { left: 150, width: CARD_WIDTH - 300, top: 330, height: 1400 }
const MONO = 'ui-monospace, Consolas, "DejaVu Sans Mono", monospace'
const INK = '#23262b'

// Everything the year came to, straight out of the till
export const receiptCard: RecapCard = {
  id: 'receipt',
  glow: '#1fc7a0',
  isShown: ({ total }) =>
    Boolean((total.freeGames ?? 0) + (total.badges ?? 0) + (total.itemsListed ?? 0)),
  draw: (ctx, { total, year, gameCount }, time) => {
    fillBackground(
      ctx,
      [
        [0, '#0fbf9f'],
        [1, '#0a5f7a'],
      ],
      700,
    )
    // Wrapping paper
    ctx.strokeStyle = 'rgb(255 255 255 / 0.09)'
    ctx.lineWidth = 34
    for (let x = -1900; x < CARD_WIDTH; x += 120) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x + 1920, 1920)
      ctx.stroke()
    }
    drawGlow(ctx, CARD_WIDTH / 2, 1000, 900, '160 255 220', 0.35)

    const { left, width, top, height } = PAPER
    const middle = left + width / 2
    const printed = ease(time, 0.2, 2.2)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, top, CARD_WIDTH, 1700)
    ctx.clip()
    ctx.translate(0, mix(-height, 0, printed))
    // The torn edge
    const drawPaper = () => {
      ctx.beginPath()
      ctx.moveTo(left, top - 40)
      ctx.lineTo(left + width, top - 40)
      ctx.lineTo(left + width, top + height)
      for (let x = left + width; x > left; x -= 39) {
        ctx.lineTo(x - 19.5, top + height + 26)
        ctx.lineTo(x - 39, top + height)
      }
      ctx.fill()
    }
    ctx.fillStyle = 'rgb(0 40 50 / 0.35)'
    ctx.save()
    ctx.translate(18, 22)
    drawPaper()
    ctx.restore()
    ctx.fillStyle = '#fdfcf6'
    drawPaper()

    const line = (
      text: string,
      y: number,
      size = 36,
      align: CanvasTextAlign = 'center',
      weight = 700,
    ) => {
      ctx.font = `${weight} ${size}px ${MONO}`
      ctx.textAlign = align
      ctx.fillStyle = INK
      const x = align === 'center' ? middle : align === 'left' ? left + 54 : left + width - 54
      ctx.fillText(text, x, y, width - 108)
    }
    const divider = (y: number) => {
      ctx.strokeStyle = INK
      ctx.lineWidth = 4
      ctx.setLineDash([14, 12])
      ctx.beginPath()
      ctx.moveTo(left + 54, y)
      ctx.lineTo(left + width - 54, y)
      ctx.stroke()
      ctx.setLineDash([])
    }
    line('STEAM GAME IDLER', top + 100, 60)
    line(`Receipt for ${year}`, top + 154, 34, 'center', 400)
    divider(top + 200)
    const items = [
      ...(gameCount === null ? [] : [['GAMES IDLED', formatNumber(gameCount)]]),
      ['HOURS', formatHours(total.idleSecs ?? 0)],
      ['TRADING CARDS', formatNumber(total.cards ?? 0)],
      ['ACHIEVEMENTS', formatNumber(total.achievements ?? 0)],
      ['FREE GAMES', formatNumber(total.freeGames ?? 0)],
      ['BADGE LEVELS', formatNumber(total.badges ?? 0)],
      ['ITEMS LISTED', formatNumber(total.itemsListed ?? 0)],
    ]
    items.forEach(([label, value], index) => {
      const y = top + 282 + index * 82
      line(label, y, 42, 'left', 400)
      line(value, y, 48, 'right')
    })
    const totalTop = top + 282 + items.length * 82
    divider(totalTop - 20)
    line('EFFORT', totalTop + 56, 54, 'left')
    line('0.00', totalTop + 56, 54, 'right')
    line('CHANGE DUE: MORE FREE TIME', totalTop + 116, 34, 'left', 400)
    divider(totalTop + 160)
    const random = randomFrom(year)
    for (let x = left + 90; x < left + width - 90;) {
      const bar = 3 + Math.floor(random() * 4) * 3
      ctx.fillStyle = INK
      ctx.fillRect(x, totalTop + 200, bar, 110)
      x += bar + 4 + Math.floor(random() * 3) * 4
    }
    line('THANK YOU FOR IDLING WITH US', totalTop + 366, 32, 'center', 400)
    ctx.restore()

    // The slot it comes out of
    const slot = ctx.createLinearGradient(0, top - 60, 0, top + 24)
    slot.addColorStop(0, '#14323b')
    slot.addColorStop(1, '#0a1c22')
    ctx.fillStyle = slot
    ctx.beginPath()
    ctx.roundRect(left - 60, top - 60, width + 120, 84, 42)
    ctx.fill()
    ctx.fillStyle = '#000000'
    ctx.fillRect(left - 14, top - 8, width + 28, 10)

    const freeGames = total.freeGames ?? 0
    if (freeGames === 0) return
    withAlpha(ctx, ease(time, 2.6, 0.2), () => {
      ctx.save()
      ctx.translate(745, 1628)
      ctx.rotate(-0.22)
      const press = mix(2, 1, ease(time, 2.6, 0.3))
      ctx.scale(press, press)
      ctx.strokeStyle = '#e8324f'
      ctx.fillStyle = '#e8324f'
      ctx.globalAlpha = 0.85
      ctx.lineWidth = 12
      ctx.beginPath()
      ctx.roundRect(-220, -78, 440, 156, 20)
      ctx.stroke()
      ctx.font = `700 58px ${MONO}`
      ctx.textAlign = 'center'
      ctx.fillText(`${formatNumber(freeGames)}x FREE`, 0, 20, 400)
      ctx.restore()
    })
  },
}
