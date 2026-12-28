import type { Context } from './canvas'
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  drawGlow,
  drawLogo,
  drawStars,
  drawText,
  drawTruncated,
  loadFonts,
  roundedRect,
} from './canvas'
import { loadHeader } from './recapData'

const MARGIN = 80
const WIDTH = CARD_WIDTH - MARGIN * 2
const TILE_HEIGHT = 172
const TILE_GAP = 24
const GAME_ART = { width: 214, height: 100, gap: 18 }
const MUTED = 'rgb(255 255 255 / 0.65)'

export interface SummaryContent {
  title: string
  // The big number at the top
  hero: { value: string; label: string }
  stats: { value: string; label: string }[]
  highlights: { value: string; label: string }[]
  // Only with Gamer
  topGames: { title: string; games: { appId: number; name: string; value: string }[] } | null
}

const tilesPerRow = (count: number) => (count === 4 ? 2 : 3)

const tilesHeight = (count: number) =>
  Math.ceil(count / tilesPerRow(count)) * (TILE_HEIGHT + TILE_GAP)

// Tiles in rows of up to three, the last row stretched to fill the width.
const drawTiles = (ctx: Context, tiles: SummaryContent['stats'], top: number) => {
  const perRow = tilesPerRow(tiles.length)
  let y = top
  for (let start = 0; start < tiles.length; start += perRow) {
    const row = tiles.slice(start, start + perRow)
    const width = (WIDTH - TILE_GAP * (row.length - 1)) / row.length
    row.forEach((tile, index) => {
      const x = MARGIN + index * (width + TILE_GAP)
      roundedRect(ctx, x, y, width, TILE_HEIGHT, 28)
      ctx.fillStyle = 'rgb(255 255 255 / 0.06)'
      ctx.fill()
      ctx.strokeStyle = 'rgb(255 255 255 / 0.12)'
      ctx.lineWidth = 2
      ctx.stroke()
      const maxWidth = width - 64
      drawText(ctx, tile.value, x + 32, y + 88, { size: 60, maxWidth })
      drawText(ctx, tile.label, x + 32, y + 134, { size: 27, weight: 600, maxWidth, color: MUTED })
    })
    y += TILE_HEIGHT + TILE_GAP
  }
}

const drawTopGames = async (
  ctx: Context,
  { title, games }: NonNullable<SummaryContent['topGames']>,
  top: number,
) => {
  const art = await Promise.all(games.map(game => loadHeader(game.appId)))
  drawText(ctx, title, MARGIN, top + 40, { size: 38, maxWidth: WIDTH })
  games.forEach((game, index) => {
    const y = top + 74 + index * (GAME_ART.height + GAME_ART.gap)
    ctx.save()
    roundedRect(ctx, MARGIN, y, GAME_ART.width, GAME_ART.height, 14)
    ctx.clip()
    ctx.fillStyle = 'rgb(255 255 255 / 0.1)'
    ctx.fillRect(MARGIN, y, GAME_ART.width, GAME_ART.height)
    const image = art[index]
    if (image) ctx.drawImage(image, MARGIN, y, GAME_ART.width, GAME_ART.height)
    ctx.restore()

    const baseline = y + GAME_ART.height / 2 + 12
    const right = CARD_WIDTH - MARGIN
    const valueWidth = drawText(ctx, game.value, right, baseline, { size: 34, align: 'right' })
    const x = MARGIN + GAME_ART.width + 30
    drawTruncated(ctx, game.name, x, baseline, {
      size: 32,
      weight: 600,
      maxWidth: right - valueWidth - 30 - x,
    })
  })
}

// The year on a single picture. Deliberately without the account's name or avatar: it's made to be
// shared, and not everyone wants their Steam account next to what SGI did for it.
export const drawSummary = async (canvas: HTMLCanvasElement, content: SummaryContent) => {
  await loadFonts()
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d canvas')

  const heroSize = 170
  const heroBaseline = 300 + heroSize
  const labelSize = heroSize * 0.3
  const heroWidth = drawText(ctx, content.hero.value, 0, 0, { size: heroSize })
  const labelWidth = drawText(ctx, content.hero.label, 0, 0, { size: labelSize, weight: 600 })
  // Next to the number if there's room for both, and otherwise below it, clear of the part of a comma
  // that hangs under it
  const isLabelBeside = heroWidth + 28 + labelWidth <= WIDTH
  const labelBaseline = isLabelBeside ? heroBaseline : heroBaseline + heroSize * 0.2 + 46

  const statsTop = labelBaseline + (isLabelBeside ? 84 : 48)
  const highlightsTop = statsTop + tilesHeight(content.stats.length)
  const gamesTop = highlightsTop + tilesHeight(content.highlights.length) + 20
  const end = content.topGames
    ? gamesTop + 74 + content.topGames.games.length * (GAME_ART.height + GAME_ART.gap)
    : highlightsTop
  const height = Math.max(CARD_HEIGHT, end + 56)
  // Also clears what was only drawn to measure it
  canvas.width = CARD_WIDTH
  canvas.height = height

  ctx.fillStyle = '#050506'
  ctx.fillRect(0, 0, CARD_WIDTH, height)
  drawGlow(ctx, 120, 260, 820, '130 70 230', 0.55)
  drawGlow(ctx, CARD_WIDTH, height * 0.5, 780, '40 140 210', 0.55)
  drawGlow(ctx, 160, height, 820, '230 100 50', 0.55)
  drawStars(ctx, 0, { count: 150, seed: 7, bottom: height })

  // Shares out what's left over in a year with little on it
  ctx.translate(0, (height - end - 56) / 2)

  drawLogo(ctx, MARGIN - 1, 77, 60, '#ffffff')
  drawText(ctx, 'Steam Game Idler', MARGIN + 74, 104, { size: 34, weight: 600 })
  drawText(ctx, 'steamgameidler.com', MARGIN + 74, 136, { size: 24, weight: 600, color: MUTED })

  const gradient = ctx.createLinearGradient(MARGIN, 0, MARGIN + 700, 0)
  gradient.addColorStop(0, 'hsl(190 65% 74%)')
  gradient.addColorStop(0.55, 'hsl(250 70% 80%)')
  gradient.addColorStop(1, 'hsl(320 60% 78%)')
  drawText(ctx, content.title, MARGIN - 4, 272, { size: 112, maxWidth: WIDTH, color: gradient })

  drawText(ctx, content.hero.value, MARGIN - 6, heroBaseline, { size: heroSize, maxWidth: WIDTH })
  drawText(
    ctx,
    content.hero.label,
    isLabelBeside ? MARGIN + heroWidth + 22 : MARGIN,
    labelBaseline,
    { size: isLabelBeside ? labelSize : 38, weight: 600, maxWidth: WIDTH, color: MUTED },
  )

  drawTiles(ctx, content.stats, statsTop)
  drawTiles(ctx, content.highlights, highlightsTop)
  if (content.topGames) await drawTopGames(ctx, content.topGames, gamesTop)
}
