import type { Context } from '../canvas'
import type { RecapCard } from '../cards'
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  drawGlow,
  drawText,
  fillBackground,
  formatHours,
  randomFrom,
  roundedRect,
} from '../canvas'

const CENTER_X = CARD_WIDTH / 2
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const TILE = { width: 38, height: 78, gap: 4 }
const NAME_LENGTH = 15
const ROW_LENGTH = 3 + 1 + NAME_LENGTH + 1 + 4
const BOARD_LEFT = (CARD_WIDTH - ROW_LENGTH * (TILE.width + TILE.gap)) / 2

const drawTile = (ctx: Context, letter: string, column: number, y: number, color: string) => {
  const x = BOARD_LEFT + column * (TILE.width + TILE.gap)
  const face = ctx.createLinearGradient(0, y, 0, y + TILE.height)
  face.addColorStop(0, '#34373f')
  face.addColorStop(0.49, '#26282f')
  face.addColorStop(0.5, '#1b1d22')
  face.addColorStop(1, '#2a2d34')
  ctx.fillStyle = face
  roundedRect(ctx, x, y, TILE.width, TILE.height, 6)
  ctx.fill()
  ctx.font = '700 46px ui-monospace, Consolas, "DejaVu Sans Mono", monospace'
  ctx.textAlign = 'center'
  ctx.fillStyle = color
  ctx.fillText(letter, x + TILE.width / 2, y + 55, TILE.width)
  ctx.fillStyle = 'rgb(8 9 11 / 0.55)'
  ctx.fillRect(x, y + TILE.height / 2 - 1, TILE.width, 2)
}

// A station's departure board, with every month's game flipping into place
export const departuresCard: RecapCard = {
  id: 'months',
  glow: '#f5b82e',
  isShown: ({ monthGames }) => monthGames.filter(game => game !== null).length > 1,
  draw: (ctx, { year, monthGames }, time) => {
    fillBackground(ctx, [
      [0, '#262a33'],
      [0.35, '#14161b'],
      [1, '#0b0c0f'],
    ])
    drawGlow(ctx, CENTER_X, 120, 800, '255 200 80', 0.3)
    // The hall's lamps
    for (const x of [270, 540, 810]) {
      ctx.fillStyle = '#fff1c4'
      roundedRect(ctx, x - 90, 176, 180, 12, 6)
      ctx.fill()
      drawGlow(ctx, x, 182, 220, '255 220 130', 0.4)
    }
    drawText(ctx, 'Every month had', CENTER_X, 312, { size: 72, align: 'center' })
    drawText(ctx, 'a main character', CENTER_X, 396, {
      size: 72,
      align: 'center',
      color: '#ffcc4d',
    })

    const boardTop = 470
    ctx.fillStyle = '#08090b'
    roundedRect(ctx, 20, boardTop, CARD_WIDTH - 40, 1290, 28)
    ctx.fill()
    ctx.strokeStyle = '#3b3f48'
    ctx.lineWidth = 6
    ctx.stroke()
    const heading = { size: 30, weight: 600, color: '#ffcc4d' }
    drawText(ctx, 'MONTH', BOARD_LEFT, boardTop + 58, heading)
    drawText(ctx, 'GAME', BOARD_LEFT + 4 * 42, boardTop + 58, heading)
    drawText(ctx, 'HOURS', CARD_WIDTH - BOARD_LEFT - 4, boardTop + 58, {
      ...heading,
      align: 'right',
    })

    const random = randomFrom(Math.floor(time * 16) + 1)
    monthGames.forEach((game, month) => {
      const name = new Date(year, month, 1).toLocaleDateString('en-US', { month: 'short' })
      const hours = game ? formatHours(game.counts.idleSecs ?? 0).replace(',', '') : ''
      // By character rather than by code unit, so none are cut in half
      const title = [...(game?.name ?? '').toUpperCase()].slice(0, NAME_LENGTH)
      const row = [
        ...name.toUpperCase().slice(0, 3).padEnd(4),
        ...title,
        ...' '.repeat(NAME_LENGTH - title.length + 1),
        ...hours.slice(0, 4).padStart(4),
      ]
      const y = boardTop + 88 + month * 98
      row.forEach((letter, column) => {
        if (column === 3 || column === 4 + NAME_LENGTH) return
        // Each one flips through some letters before it stops
        const stopsAt = 0.3 + month * 0.16 + column * 0.045
        const isFlipping = time < stopsAt && time > stopsAt - 1.1
        const shown = isFlipping ? LETTERS[Math.floor(random() * LETTERS.length)] : letter
        const isBlank = time <= stopsAt - 1.1
        const color = column < 3 ? '#ffcc4d' : column > 4 + NAME_LENGTH ? '#7de3ff' : '#ffffff'
        drawTile(ctx, isBlank ? '' : shown, column, y, isFlipping ? '#8b909c' : color)
      })
    })
    const floor = ctx.createLinearGradient(0, 1760, 0, CARD_HEIGHT)
    floor.addColorStop(0, 'rgb(255 200 80 / 0.08)')
    floor.addColorStop(1, 'rgb(255 200 80 / 0)')
    ctx.fillStyle = floor
    ctx.fillRect(0, 1760, CARD_WIDTH, 160)
  },
}
