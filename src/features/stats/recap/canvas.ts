import { LOGO_PATH } from '@/shared/components/dashboard/Logo'
import { FONT_CSS_VARS } from '@/shared/theme/font'

// What the recap's cards are drawn with. A card is a function of time, so the same code plays it on
// screen and makes the picture that's saved.

export type Context = CanvasRenderingContext2D

export const CARD_WIDTH = 1080
export const CARD_HEIGHT = 1920
export const MARGIN = 84

type FontName = keyof typeof FONT_CSS_VARS

const families = new Map<FontName, string>()

// next/font gives each font a generated name, only known at runtime
const fontFamily = (name: FontName) => {
  let family = families.get(name)
  if (!family) {
    const styles = getComputedStyle(document.documentElement)
    family = `${styles.getPropertyValue(FONT_CSS_VARS[name]) || 'sans-serif'}, sans-serif`
    families.set(name, family)
  }
  return family
}

const CARD_FONTS: [FontName, number][] = [
  ['audiowide', 400],
  ['bungee', 400],
  ['cinzelDecorative', 700],
  ['inter', 600],
  ['inter', 700],
  ['montserrat', 700],
  ['orbitron', 800],
  ['silkscreen', 400],
]

// The browser only downloads a font once something uses it, and a canvas doesn't wait for that.
export const loadFonts = () =>
  Promise.all(
    CARD_FONTS.map(([name, weight]) => document.fonts.load(`${weight} 60px ${fontFamily(name)}`)),
  )

// Time

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))

// How far along something is that starts at `start` and takes `duration` seconds, slowing to a stop
export const ease = (time: number, start: number, duration: number) =>
  1 - (1 - clamp((time - start) / duration)) ** 3

// The same, but going a little too far and settling back
export const pop = (time: number, start: number, duration: number) => {
  const x = clamp((time - start) / duration) - 1
  return 1 + 2.4 * x ** 3 + 1.4 * x ** 2
}

export const mix = (from: number, to: number, amount: number) => from + (to - from) * amount

// Random numbers that are the same every time, so nothing jumps between two frames
export const randomFrom = (seed: number) => {
  let state = seed
  return () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
}

// Text

export const formatNumber = (value: number, digits = 0) =>
  value.toLocaleString('en-US', { maximumFractionDigits: digits })

export const formatHours = (seconds: number) =>
  formatNumber(seconds / 3600, seconds < 36000 ? 1 : 0)

export const plural = (count: number, one: string, many = `${one}s`) => (count === 1 ? one : many)

interface TextOptions {
  size: number
  font?: FontName
  weight?: number
  color?: string | CanvasGradient
  align?: CanvasTextAlign
  // Drawn smaller if it would be wider than this
  maxWidth?: number
}

const setFont = (
  ctx: Context,
  text: string,
  { size, font = 'inter', weight = 700, maxWidth }: TextOptions,
) => {
  const family = fontFamily(font)
  ctx.font = `${weight} ${size}px ${family}`
  const width = ctx.measureText(text).width
  if (!maxWidth || width <= maxWidth) return size
  const smaller = (size * maxWidth) / width
  ctx.font = `${weight} ${smaller}px ${family}`
  return smaller
}

export const drawText = (
  ctx: Context,
  text: string,
  x: number,
  y: number,
  options: TextOptions,
) => {
  setFont(ctx, text, options)
  ctx.textAlign = options.align ?? 'left'
  ctx.fillStyle = options.color ?? '#ffffff'
  ctx.fillText(text, x, y)
  return ctx.measureText(text).width
}

// Text with a thick edge and a solid shadow, like a sticker
export const drawSticker = (
  ctx: Context,
  text: string,
  x: number,
  y: number,
  options: TextOptions & { edge: string; edgeWidth: number; shadow?: number },
) => {
  const size = setFont(ctx, text, options)
  const width = options.edgeWidth * (size / options.size)
  ctx.textAlign = options.align ?? 'left'
  ctx.lineJoin = 'round'
  ctx.lineWidth = width * 2
  ctx.strokeStyle = options.edge
  ctx.fillStyle = options.edge
  const shadow = options.shadow ?? 0
  for (let step = shadow; step >= 0; step -= 4) ctx.strokeText(text, x + step, y + step)
  ctx.fillStyle = options.color ?? '#ffffff'
  ctx.fillText(text, x, y)
}

// Cut short with an ellipsis. Uses the font that's already set.
export const truncate = (ctx: Context, text: string, maxWidth: number) => {
  if (ctx.measureText(text).width <= maxWidth) return text
  let shown = text
  while (shown.length > 1 && ctx.measureText(`${shown}…`).width > maxWidth) {
    shown = shown.slice(0, -1).trimEnd()
  }
  return `${shown}…`
}

export const drawTruncated = (
  ctx: Context,
  text: string,
  x: number,
  y: number,
  options: TextOptions & { maxWidth: number },
) => {
  setFont(ctx, text, { ...options, maxWidth: undefined })
  ctx.textAlign = options.align ?? 'left'
  ctx.fillStyle = options.color ?? '#ffffff'
  ctx.fillText(truncate(ctx, text, options.maxWidth), x, y)
}

// Shapes

// `size` is its height
export const drawLogo = (ctx: Context, x: number, y: number, size: number, color: string) => {
  ctx.save()
  ctx.translate(x, y)
  // The mark fills a 220 unit square that starts at 18, 18
  ctx.scale(size / 220, size / 220)
  ctx.translate(-18, -18)
  ctx.fillStyle = color
  ctx.fill(new Path2D(LOGO_PATH))
  ctx.restore()
}

export const fillBackground = (ctx: Context, stops: [number, string][], x = 0) => {
  const gradient = ctx.createLinearGradient(0, 0, x, CARD_HEIGHT)
  for (const [at, color] of stops) gradient.addColorStop(at, color)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
}

// `color` is space separated red, green and blue
export const drawGlow = (
  ctx: Context,
  x: number,
  y: number,
  radius: number,
  color: string,
  strength = 0.5,
) => {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, `rgb(${color} / ${strength})`)
  gradient.addColorStop(0.5, `rgb(${color} / ${strength * 0.3})`)
  gradient.addColorStop(1, `rgb(${color} / 0)`)
  ctx.fillStyle = gradient
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

export const drawStars = (
  ctx: Context,
  time: number,
  { count, seed, bottom = CARD_HEIGHT }: { count: number; seed: number; bottom?: number },
) => {
  const random = randomFrom(seed)
  for (let i = 0; i < count; i++) {
    const x = random() * CARD_WIDTH
    const y = random() * bottom
    const size = 1 + random() * 2.4
    const twinkle = 0.55 + 0.45 * Math.sin(time * (0.8 + random() * 2) + random() * 6)
    ctx.fillStyle = `rgb(255 255 255 / ${(0.15 + random() * 0.7) * twinkle})`
    ctx.fillRect(x, y, size, size)
  }
}

export const roundedRect = (
  ctx: Context,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) => {
  ctx.beginPath()
  ctx.roundRect(x, y, width, height, radius)
}

// Fills the area without stretching the picture, cutting off what doesn't fit
export const drawCover = (
  ctx: Context,
  image: HTMLImageElement | HTMLCanvasElement,
  x: number,
  y: number,
  width: number,
  height: number,
  radius = 0,
) => {
  const scale = Math.max(width / image.width, height / image.height)
  const cutWidth = width / scale
  const cutHeight = height / scale
  ctx.save()
  roundedRect(ctx, x, y, width, height, radius)
  ctx.clip()
  ctx.drawImage(
    image,
    (image.width - cutWidth) / 2,
    (image.height - cutHeight) / 2,
    cutWidth,
    cutHeight,
    x,
    y,
    width,
    height,
  )
  ctx.restore()
}

// Draws with `x, y` as the middle, turned and scaled around it
export const around = (
  ctx: Context,
  x: number,
  y: number,
  { angle = 0, scale = 1 }: { angle?: number; scale?: number },
  draw: () => void,
) => {
  if (scale <= 0) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(scale, scale)
  draw()
  ctx.restore()
}

export const withAlpha = (ctx: Context, alpha: number, draw: () => void) => {
  if (alpha <= 0) return
  ctx.save()
  ctx.globalAlpha *= clamp(alpha)
  draw()
  ctx.restore()
}

export const drawStarShape = (
  ctx: Context,
  points: number,
  outer: number,
  inner: number,
  angle = 0,
) => {
  ctx.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? outer : inner
    const at = angle + (i * Math.PI) / points - Math.PI / 2
    ctx.lineTo(Math.cos(at) * radius, Math.sin(at) * radius)
  }
  ctx.closePath()
}
