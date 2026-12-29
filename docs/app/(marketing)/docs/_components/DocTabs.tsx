'use client'

import type { ReactNode, SyntheticEvent } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from 'fumadocs-ui/components/tabs'

export interface DocTabItem {
  value: string
  label: string
  icon?: ReactNode
}

interface DocTabsProps {
  /**
   * Storage key shared by every block of this kind: picking a tab in one switches them all, on
   * this page and the next, and the pick is remembered across visits (Fumadocs' `persist`).
   */
  group: string
  items: DocTabItem[]
  defaultValue: string
  children: ReactNode
}

// Picking a tab also switches the blocks above, which can be much longer or shorter in the new one. This
// scrolls along with them, so the tabs stay under the reader's pointer.
const keepInPlace = ({ currentTarget }: SyntheticEvent<HTMLElement>) => {
  const { top } = currentTarget.getBoundingClientRect()
  // Called after the page has its new size but before it's drawn, so nothing is seen to move.
  const observer = new ResizeObserver(() => {
    const moved = currentTarget.getBoundingClientRect().top - top
    if (Math.abs(moved) >= 1) window.scrollBy({ top: moved, behavior: 'instant' })
  })
  observer.observe(document.body)
  // The blocks don't all switch at once. After this it's the reader who scrolls.
  setTimeout(() => observer.disconnect(), 200)
}

/**
 * The base of the docs' remembered tab sets (OsTabs, SignInTabs, CredentialTabs). Every item's
 * trigger always renders, so give each block one `<DocTab>` per item.
 */
export function DocTabs({ group, items, defaultValue, children }: DocTabsProps) {
  return (
    <Tabs groupId={group} persist defaultValue={defaultValue}>
      <TabsList onClickCapture={keepInPlace} onKeyDownCapture={keepInPlace}>
        {items.map(({ value, label, icon }) => (
          <TabsTrigger key={value} value={value}>
            {icon}
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      {children}
    </Tabs>
  )
}

interface DocTabProps {
  value: string
  children: ReactNode
}

export function DocTab({ value, children }: DocTabProps) {
  return (
    // `keepMounted` keeps every panel in the static HTML (hidden when inactive). Base UI otherwise
    // renders an inactive panel empty, which would drop its text from what search engines index,
    // and stop `#anchor` links into it from finding their target: Fumadocs' Tabs only switches to
    // the panel holding a link's target if that target is actually in the page.
    <TabsContent value={value} keepMounted>
      {children}
    </TabsContent>
  )
}
