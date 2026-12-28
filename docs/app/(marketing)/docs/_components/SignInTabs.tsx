import type { ReactNode } from 'react'
import type { DocTabItem } from './DocTabs'
import { DocTab, DocTabs } from './DocTabs'
import { SteamIcon, WindowsIcon } from '@/lib/icons'

type SignInMethod = 'steam' | 'local'

// Its own group, not OsTabs': which sign-in method someone uses doesn't follow from their OS
// (Windows has both).
const SIGN_IN_GROUP = 'sgi-docs-sign-in'

const SIGN_IN_TABS: DocTabItem[] = [
  { value: 'steam', label: 'Steam Sign-in', icon: <SteamIcon /> },
  { value: 'local', label: 'Local Sign-in (Windows only)', icon: <WindowsIcon /> },
]

interface SignInTabsProps {
  children: ReactNode
}

/**
 * Steam Sign-in / Local Sign-in tabs for the two sign-in procedures (how-to-sign-in.mdx). Steam
 * Sign-in is the default: it's the recommended method and the only one on Linux and macOS. Wrap
 * one `<SignInTab>` per method.
 */
export function SignInTabs({ children }: SignInTabsProps) {
  return (
    <DocTabs group={SIGN_IN_GROUP} items={SIGN_IN_TABS} defaultValue='steam'>
      {children}
    </DocTabs>
  )
}

interface SignInTabProps {
  method: SignInMethod
  children: ReactNode
}

export function SignInTab({ method, children }: SignInTabProps) {
  return <DocTab value={method}>{children}</DocTab>
}
