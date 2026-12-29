'use client'

import type { ReactNode } from 'react'
import type { DocTabItem } from './DocTabs'
import { DocTab, DocTabs } from './DocTabs'
import { JavascriptIcon, ReactIcon, VueIcon } from '@/lib/icons'

type Framework = 'javascript' | 'react' | 'vue'

// The plugin starter projects.
const FRAMEWORK_TABS: DocTabItem[] = [
  { value: 'javascript', label: 'JavaScript', icon: <JavascriptIcon /> },
  { value: 'react', label: 'React', icon: <ReactIcon /> },
  { value: 'vue', label: 'Vue', icon: <VueIcon /> },
]

interface FrameworkTabsProps {
  children: ReactNode
}

/** JavaScript/React/Vue tabs for plugin code. Give every block one `<FrameworkTab>` for each. */
export function FrameworkTabs({ children }: FrameworkTabsProps) {
  return (
    <DocTabs group='sgi-docs-framework' items={FRAMEWORK_TABS} defaultValue='javascript'>
      {children}
    </DocTabs>
  )
}

interface FrameworkTabProps {
  framework: Framework
  children: ReactNode
}

export function FrameworkTab({ framework, children }: FrameworkTabProps) {
  return <DocTab value={framework}>{children}</DocTab>
}
