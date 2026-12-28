import { useEffect, useState } from 'react'

// Whether the page has been scrolled as far as an element: it's in view, or already further up. The
// ref goes on the element, which may come and go.
export const useHasReached = () => {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const [hasReached, setHasReached] = useState(false)

  useEffect(() => {
    if (!element) return
    const observer = new IntersectionObserver(
      entries => setHasReached((entries.at(-1)?.intersectionRatio ?? 0) >= 0.9),
      {
        root: element.closest('.page-content'),
        // Everything above counts as in view, or jumping right past it would go unnoticed
        rootMargin: '100000px 0px 0px 0px',
        threshold: 0.9,
      },
    )
    observer.observe(element)
    return () => {
      observer.disconnect()
      setHasReached(false)
    }
  }, [element])

  return [setElement, hasReached] as const
}
