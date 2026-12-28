import type { Context } from './canvas'
import type { RecapData } from './recapData'
import { CARD_HEIGHT, CARD_WIDTH, drawLogo, drawText } from './canvas'
import { achievementsCard } from './cards/achievementsCard'
import { arcadeCard } from './cards/arcadeCard'
import { cardsCard } from './cards/cardsCard'
import { cityCard } from './cards/cityCard'
import { coverCard } from './cards/coverCard'
import { departuresCard } from './cards/departuresCard'
import { favoriteCard } from './cards/favoriteCard'
import { hoursCard } from './cards/hoursCard'
import { moreCard } from './cards/moreCard'
import { proCard } from './cards/proCard'
import { receiptCard } from './cards/receiptCard'
import { summaryCard } from './cards/summaryCard'
import { typeCard } from './cards/typeCard'

// One picture of the story. The text on them is English for everyone: they're made to be shared, and all
// of it would be a lot to translate for something people see once a year.
export interface RecapCard {
  // Also part of the saved picture's name, so letters and digits only
  id: string
  // Lights up the window around the card
  glow: string
  // Always shown if it's left out
  isShown?: (data: RecapData) => boolean
  // Offers an upgrade instead of telling something about the year, so there's nothing to save
  isOffer?: boolean
  // False for a card that has the website on it already
  hasBrand?: boolean
  // `time` is in seconds since the card came on. Everything has arrived by `SETTLED_TIME`.
  draw: (ctx: Context, data: RecapData, time: number) => void
}

export const CARD_SECONDS = 8

// The moment that's saved, copied, and shown when animations are off
export const SETTLED_TIME = 6.3

const BRAND_COLOR = 'rgb(255 255 255 / 0.9)'

const CARDS = [
  coverCard,
  hoursCard,
  arcadeCard,
  favoriteCard,
  cityCard,
  departuresCard,
  cardsCard,
  achievementsCard,
  receiptCard,
  proCard,
  typeCard,
  summaryCard,
  moreCard,
]

export const cardsFor = (data: RecapData) => CARDS.filter(card => card.isShown?.(data) ?? true)

// Fills the canvas, whatever its size
export const drawCard = (
  canvas: HTMLCanvasElement,
  card: RecapCard,
  data: RecapData,
  time: number,
) => {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(canvas.width / CARD_WIDTH, 0, 0, canvas.height / CARD_HEIGHT, 0, 0)
  ctx.save()
  card.draw(ctx, data, time)
  ctx.restore()
  if (card.hasBrand === false) return
  // The logo and the address together in the middle
  const logo = { size: 44, gap: 14 }
  const baseline = CARD_HEIGHT - 52
  const width = drawText(
    ctx,
    'steamgameidler.com',
    (CARD_WIDTH + logo.size + logo.gap) / 2,
    baseline,
    {
      size: 34,
      weight: 600,
      align: 'center',
      color: BRAND_COLOR,
    },
  )
  const left = (CARD_WIDTH - logo.size - logo.gap - width) / 2
  drawLogo(ctx, left, baseline - 34, logo.size, BRAND_COLOR)
}
