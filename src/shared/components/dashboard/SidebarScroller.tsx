import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { cn } from '@heroui/react'
import { ChevronDownIcon, ChevronUpIcon } from '@/shared/icons'

// How much of a page an arrow scrolls, so that something stays in view to follow
const PAGE_SHARE = 0.7

interface ScrollArrowProps {
  direction: 'up' | 'down'
  onPress: () => void
}

// Only for the mouse: with a keyboard, moving to an item scrolls by itself.
const ScrollArrow = ({ direction, onPress }: ScrollArrowProps) => {
  const Icon = direction === 'up' ? ChevronUpIcon : ChevronDownIcon
  return (
    <button
      aria-hidden
      className={cn(
        'absolute inset-x-2 z-1 flex h-6 cursor-pointer items-center justify-center text-foreground transition-opacity hover:opacity-70',
        direction === 'up' ? 'top-0' : 'bottom-0',
      )}
      tabIndex={-1}
      type='button'
      onClick={onPress}
    >
      <Icon fontSize={16} />
    </button>
  )
}

// The sidebar's list when the window is too short for it. A scrollbar would take its room from the icons
// and push them aside, so the list fades out at that end instead, with an arrow to go on. Looks the same
// as the settings' list, which HeroUI does by itself.
export const SidebarScroller = ({ children }: { children: ReactNode }) => {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const [canGoUp, setCanGoUp] = useState(false)
  const [canGoDown, setCanGoDown] = useState(false)

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller || !contentRef.current) return
    const update = () => {
      const { scrollTop, scrollHeight, clientHeight } = scroller
      setCanGoUp(scrollTop > 1)
      setCanGoDown(scrollTop + clientHeight < scrollHeight - 1)
    }
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    // The window, and the list itself: plugins come and go, and fold away
    const observer = new ResizeObserver(update)
    observer.observe(scroller)
    observer.observe(contentRef.current)
    return () => {
      scroller.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [])

  const scroll = (pages: number) =>
    scrollerRef.current?.scrollBy({
      top: pages * scrollerRef.current.clientHeight,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })

  return (
    // The title bar reaches a little further down than the room left for it above this
    <div className='relative mt-4 min-h-0 flex-1'>
      <div
        ref={scrollerRef}
        className={cn(
          'h-full overflow-x-hidden overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          canGoUp && canGoDown
            ? 'mask-[linear-gradient(transparent,#000_3rem,#000_calc(100%-3rem),transparent)]'
            : canGoUp
              ? 'mask-[linear-gradient(transparent,#000_3rem)]'
              : canGoDown && 'mask-[linear-gradient(#000_calc(100%-3rem),transparent)]',
        )}
      >
        <div ref={contentRef} className='flex flex-col gap-4 px-2 py-2'>
          {children}
        </div>
      </div>
      {canGoUp && <ScrollArrow direction='up' onPress={() => scroll(-PAGE_SHARE)} />}
      {canGoDown && <ScrollArrow direction='down' onPress={() => scroll(PAGE_SHARE)} />}
    </div>
  )
}
