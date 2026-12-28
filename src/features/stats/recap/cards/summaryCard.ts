import type { RecapCard } from '../cards'
import { CARD_HEIGHT, CARD_WIDTH, ease, mix, withAlpha } from '../canvas'

// The whole year on one card
export const summaryCard: RecapCard = {
  id: 'summary',
  glow: '#5a7bff',
  hasBrand: false,
  draw: (ctx, { summary }, time) => {
    ctx.fillStyle = '#050506'
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
    // It's as tall as what there is to show, so usually not quite this shape
    const scale = Math.min(CARD_WIDTH / summary.width, CARD_HEIGHT / summary.height)
    const width = summary.width * scale
    const height = summary.height * scale
    const arrive = ease(time, 0, 0.9)
    withAlpha(ctx, arrive, () =>
      ctx.drawImage(
        summary,
        (CARD_WIDTH - width) / 2,
        (CARD_HEIGHT - height) / 2 + mix(90, 0, arrive),
        width,
        height,
      ),
    )
  },
}
