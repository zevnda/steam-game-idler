import { useCallback, useEffect, useRef, useState } from 'react'
import { Lightbox } from './Lightbox'
import { Button, cn } from '@heroui/react'
import { ChevronLeftIcon, ChevronRightIcon } from '@/shared/icons'

// The same two hosts as src-tauri/src/plugins/catalog.rs, for where GitHub is unreliable.
const RELEASES = 'https://github.com/zevnda/steam-game-idler-plugins/releases/download/'
const FALLBACK_HOST = 'https://cdn-steamgameidler.com/plugins/'

// A row of screenshots with a button at each end while there's more that way. Each opens at full size.
export const PluginScreenshots = ({ urls }: { urls: string[] }) => {
  const rowRef = useRef<HTMLDivElement>(null)
  const [opened, setOpened] = useState<number | null>(null)
  const [failed, setFailed] = useState<string[]>([])
  const [more, setMore] = useState({ before: false, after: false })
  // From the second host once the first has failed, and left out if that one does too.
  const screenshots = urls
    .map(src => (failed.includes(src) ? src.replace(RELEASES, FALLBACK_HOST) : src))
    .filter(src => !failed.includes(src))

  const update = useCallback(() => {
    const row = rowRef.current
    if (!row) return
    const { scrollLeft, clientWidth, scrollWidth } = row
    // A pixel to spare, since a zoomed window scrolls to fractions of one.
    setMore({ before: scrollLeft > 1, after: scrollLeft + clientWidth < scrollWidth - 1 })
  }, [])

  useEffect(() => {
    const row = rowRef.current
    if (!row) return
    const observer = new ResizeObserver(update)
    observer.observe(row)
    return () => observer.disconnect()
  }, [update])

  // To the next one that isn't fully in view.
  const move = (direction: 1 | -1) => {
    const row = rowRef.current
    const step = row?.firstElementChild?.getBoundingClientRect().width ?? 0
    const visible = Math.max(1, Math.floor((row?.clientWidth ?? 0) / Math.max(step, 1)))
    row?.scrollBy({ left: direction * visible * step, behavior: 'smooth' })
  }

  if (screenshots.length === 0) return null
  return (
    <div className='relative shrink-0'>
      <div
        ref={rowRef}
        className='flex snap-x scroll-smooth gap-4 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
        onScroll={update}
      >
        {screenshots.map((src, index) => (
          <button
            key={src}
            aria-label={`Open screenshot ${index + 1}`}
            className='shrink-0 cursor-zoom-in snap-start overflow-hidden rounded-2xl border border-border outline-none transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset'
            type='button'
            onClick={() => setOpened(index)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- from the plugin's release, and a static export has no optimiser */}
            <img
              alt=''
              className='h-72 max-w-none'
              src={src}
              onError={() => setFailed(current => [...current, src])}
              onLoad={update}
            />
          </button>
        ))}
      </div>
      {([-1, 1] as const).map(direction => {
        const Icon = direction < 0 ? ChevronLeftIcon : ChevronRightIcon
        if (!(direction < 0 ? more.before : more.after)) return null
        return (
          <Button
            key={direction}
            isIconOnly
            aria-label={direction < 0 ? 'Previous screenshots' : 'More screenshots'}
            className={cn(
              'absolute top-1/2 -translate-y-1/2 bg-white text-black shadow-lg hover:bg-white/85',
              direction < 0 ? 'left-3' : 'right-3',
            )}
            size='lg'
            onPress={() => move(direction)}
          >
            <Icon fontSize={22} />
          </Button>
        )
      })}
      <Lightbox images={screenshots} index={opened} onChange={setOpened} />
    </div>
  )
}
