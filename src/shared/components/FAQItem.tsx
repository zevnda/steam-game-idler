import type { ReactNode } from 'react'
import { useId } from 'react'
import { cn } from '@heroui/react'
import { ChevronDownIcon } from '@/shared/icons'

// One expandable question. The expand/collapse is a pure-CSS grid-rows transition (`.faq-panel`, see
// globals.css), which needs no JS-measured height. Only the question toggles it, so text in an open
// answer can be selected and its links clicked without closing it.
export function FAQItem({
  q,
  a,
  footer,
  isOpen,
  onToggle,
}: {
  q: string
  a: string
  footer?: ReactNode
  isOpen: boolean
  onToggle: () => void
}) {
  const panelId = useId()

  return (
    <div className='overflow-hidden rounded-xl bg-surface duration-150 hover:bg-surface-hover'>
      <button
        aria-controls={panelId}
        aria-expanded={isOpen}
        className='flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset'
        type='button'
        onClick={onToggle}
      >
        <span className='text-sm font-semibold text-foreground'>{q}</span>
        <ChevronDownIcon
          className={cn('faq-chevron shrink-0 text-muted', isOpen && 'is-open')}
          fontSize={12}
        />
      </button>

      {/* `inert` while closed: the panel only collapses visually, so a link inside it could
          otherwise still take keyboard focus. */}
      <div className={cn('faq-panel', isOpen && 'is-open')} id={panelId} inert={!isOpen}>
        <div>
          {/* `pre-line` so an answer's line breaks show, which is how its lists are written */}
          <div className='whitespace-pre-line px-4 pb-4 text-sm leading-relaxed text-muted'>
            {a}
            {footer}
          </div>
        </div>
      </div>
    </div>
  )
}
