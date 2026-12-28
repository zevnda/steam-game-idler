import type { RecapData } from '../recap/recapData'
import type { HistoryDetail, HistoryTotals } from '../types'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  TbChevronLeft,
  TbChevronRight,
  TbPlayerPauseFilled,
  TbPlayerPlayFilled,
  TbX,
} from 'react-icons/tb'
import { CARD_HEIGHT, CARD_WIDTH } from '../recap/canvas'
import { CARD_SECONDS, cardsFor, drawCard, SETTLED_TIME } from '../recap/cards'
import { drawSummary } from '../recap/drawSummary'
import { loadRecapData } from '../recap/recapData'
import { summaryContent } from '../recap/summaryContent'
import { RecapButtons } from './RecapButtons'
import { UpgradeButton } from './UpgradeButton'
import { cn, Spinner } from '@heroui/react'
import { useGamesListStore } from '@/shared/stores/gamesListStore'
import { usePlatformStore } from '@/shared/stores/platformStore'

interface RecapStoryProps {
  year: number
  totals: HistoryTotals
  // Only with Gamer
  detail: HistoryDetail | null
  isFree: boolean
  onClose: () => void
}

const useRecapData = ({ year, totals, detail, isFree }: Omit<RecapStoryProps, 'onClose'>) => {
  const [data, setData] = useState<RecapData | null>(null)
  // Kept as it was when the story opened, so that it doesn't start again whenever more is counted
  const [source] = useState({ year, totals, detail, isFree })

  useEffect(() => {
    let isCurrent = true
    const { games } = useGamesListStore.getState()
    const nameOf = (appId: number) =>
      games.find(game => game.appId === appId)?.name ?? String(appId)
    const load = async () => {
      const summary = document.createElement('canvas')
      await drawSummary(summary, summaryContent(source.year, source.totals, source.detail, nameOf))
      const loaded = await loadRecapData({ ...source, nameOf, summary })
      if (isCurrent) setData(loaded)
    }
    load().catch(error => console.error('Error in (loadRecapData):', error))
    return () => {
      isCurrent = false
    }
  }, [source])

  return data
}

const sideButtonClass =
  'hidden size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white outline-none transition hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white disabled:cursor-default disabled:opacity-25 sm:flex'
const topButtonClass =
  'pointer-events-auto flex size-8 cursor-pointer items-center justify-center rounded-full bg-black/35 text-white outline-none transition hover:bg-black/60 focus-visible:ring-2 focus-visible:ring-white'

// The year as a story: cards that play one after another, each one a picture that can be saved.
export const RecapStory = ({ onClose, ...source }: RecapStoryProps) => {
  const { year } = source
  const data = useRecapData(source)
  const isStill =
    usePlatformStore(state => state.forceReducedMotion) === true ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [index, setIndex] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const progressRef = useRef<HTMLSpanElement>(null)
  // Seconds into the current card. Not state, since it changes on every frame.
  const elapsed = useRef(0)

  const cards = data ? cardsFor(data) : []
  const card = cards[index]
  const count = cards.length

  const goTo = useCallback(
    (to: number) => {
      if (to < 0 || to >= count) return
      elapsed.current = 0
      setIndex(to)
    },
    [count],
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !data || !card) return
    let frame = 0
    let last = performance.now()
    const draw = (now: number) => {
      // Capped, so that coming back to a hidden window doesn't skip ahead
      if (!isPaused) elapsed.current += Math.min(0.1, (now - last) / 1000)
      last = now
      // As sharp as it's shown, but never more than the saved picture
      const width = Math.min(CARD_WIDTH, Math.round(canvas.clientWidth * window.devicePixelRatio))
      if (width > 0 && canvas.width !== width) {
        canvas.width = width
        canvas.height = Math.round((width * CARD_HEIGHT) / CARD_WIDTH)
      }
      drawCard(canvas, card, data, isStill ? SETTLED_TIME : elapsed.current)
      const progress = Math.min(1, elapsed.current / CARD_SECONDS)
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${progress})`
      if (progress === 1 && !isPaused && index < count - 1) {
        goTo(index + 1)
        return
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [data, card, index, count, isPaused, isStill, goTo])

  // Each card arrives with a little movement
  useEffect(() => {
    if (isStill) return
    canvasRef.current?.animate(
      [
        { opacity: 0.2, transform: 'scale(1.05)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 380, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    )
  }, [index, isStill])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') goTo(index + 1)
      else if (event.key === 'ArrowLeft') goTo(index - 1)
      // A focused button already does something with the space bar
      else if (event.key === ' ' && !(event.target as HTMLElement).closest('button')) {
        event.preventDefault()
        setIsPaused(paused => !paused)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [goTo, index])

  const getPicture = () => {
    if (!data || !card) return null
    const picture = document.createElement('canvas')
    picture.width = CARD_WIDTH
    picture.height = CARD_HEIGHT
    drawCard(picture, card, data, SETTLED_TIME)
    return picture
  }

  return (
    <div className='relative flex flex-col items-center gap-4'>
      <div
        aria-hidden
        className='recap-glow pointer-events-none absolute -inset-60 transition-[background-color] duration-700'
        style={{ backgroundColor: card?.glow ?? '#5b3df0' }}
      />
      <div className='relative flex items-center gap-5'>
        <button
          aria-label='Previous card'
          className={sideButtonClass}
          disabled={index === 0}
          type='button'
          onClick={() => goTo(index - 1)}
        >
          <TbChevronLeft fontSize={22} />
        </button>
        <div className='relative aspect-9/16 h-[min(calc(100vh-8.5rem),54rem)] overflow-hidden rounded-3xl bg-[#0a0524] shadow-[0_30px_90px_-20px_rgb(0_0_0/0.9)] ring-1 ring-white/15'>
          <canvas
            ref={canvasRef}
            aria-label={`Recap card ${index + 1} of ${count}`}
            className='block size-full'
            role='img'
          />
          {!data && (
            <div className='absolute inset-0 flex items-center justify-center'>
              <Spinner size='lg' />
            </div>
          )}
          {/* Both halves of the picture turn the page, as stories do everywhere else */}
          <button
            aria-hidden
            className='absolute inset-y-0 left-0 w-1/3 cursor-pointer'
            tabIndex={-1}
            type='button'
            onClick={() => goTo(index - 1)}
          />
          <button
            aria-hidden
            className='absolute inset-y-0 right-0 w-2/3 cursor-pointer'
            tabIndex={-1}
            type='button'
            onClick={() => goTo(index + 1)}
          />
          {card?.isOffer && (
            <div className='pointer-events-none absolute inset-x-0 bottom-[11%] flex justify-center *:pointer-events-auto'>
              <UpgradeButton onBefore={onClose} />
            </div>
          )}
          <div className='pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-2 bg-linear-to-b from-black/45 to-transparent p-3 pb-6'>
            <div aria-hidden className='flex gap-1'>
              {cards.map(({ id }, at) => (
                <span key={id} className='h-1 flex-1 overflow-hidden rounded-full bg-white/30'>
                  <span
                    ref={at === index ? progressRef : undefined}
                    // Remounted when it's no longer the current one, which clears its style
                    key={at === index ? 'current' : 'other'}
                    className={cn(
                      'block h-full origin-left rounded-full bg-white',
                      at >= index && 'transform-[scaleX(0)]',
                    )}
                  />
                </span>
              ))}
            </div>
            <div className='flex justify-end gap-2'>
              <button
                aria-label={isPaused ? 'Play' : 'Pause'}
                className={topButtonClass}
                type='button'
                onClick={() => setIsPaused(paused => !paused)}
              >
                {isPaused ? (
                  <TbPlayerPlayFilled fontSize={15} />
                ) : (
                  <TbPlayerPauseFilled fontSize={15} />
                )}
              </button>
              <button aria-label='Close' className={topButtonClass} type='button' onClick={onClose}>
                <TbX fontSize={16} />
              </button>
            </div>
          </div>
        </div>
        <button
          aria-label='Next card'
          className={sideButtonClass}
          disabled={index >= count - 1}
          type='button'
          onClick={() => goTo(index + 1)}
        >
          <TbChevronRight fontSize={22} />
        </button>
      </div>
      <div className='relative flex gap-2'>
        <RecapButtons
          getPicture={getPicture}
          isDisabled={!data || card?.isOffer === true}
          name={`${year}-${card?.id ?? 'recap'}`}
        />
      </div>
    </div>
  )
}
