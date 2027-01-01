import type { MDXComponents } from 'mdx/types'
import { ImageZoom } from 'fumadocs-ui/components/image-zoom'
import defaultMdxComponents from 'fumadocs-ui/mdx'
import ChangelogBanner from '@/app/(marketing)/_components/ChangelogBanner'
import SignInBadge from '@/app/(marketing)/_components/SignInBadge'
import TierBadge from '@/app/(marketing)/_components/TierBadge'
import { CredentialTab, CredentialTabs } from '@/app/(marketing)/docs/_components/CredentialTabs'
import { FrameworkTab, FrameworkTabs } from '@/app/(marketing)/docs/_components/FrameworkTabs'
import Only from '@/app/(marketing)/docs/_components/Only'
import { OsTab, OsTabs } from '@/app/(marketing)/docs/_components/OsTabs'
import { SignInTab, SignInTabs } from '@/app/(marketing)/docs/_components/SignInTabs'
import TableCell from '@/app/(marketing)/docs/_components/TableCell'

// eslint-disable-next-line no-restricted-syntax
export function getMDXComponents(components?: MDXComponents): MDXComponents {
  return {
    ...defaultMdxComponents,
    // Per-OS content: synced tabs for blocks that differ per OS, a tag for one-off notes
    FrameworkTabs,
    FrameworkTab,
    OsTabs,
    OsTab,
    Only,
    // The two sign-in procedures (how-to-sign-in.mdx) and Steam Credentials methods
    SignInTabs,
    SignInTab,
    CredentialTabs,
    CredentialTab,
    // Labels in changelog entries: what's part of a PRO plan, and what needs one way of signing in
    TierBadge,
    SignInBadge,
    // At the top of a changelog entry, for a release with something big in it
    ChangelogBanner,
    td: TableCell,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    img: props => <ImageZoom className='rounded-md' {...(props as any)} />,
    ...components,
  }
}
