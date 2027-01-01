// Shared by /changelog (page.tsx) and its RSS feed (rss.xml/route.ts), so both list releases in
// the same order.

import { compareVersions } from '@/lib/changelog'

interface Release {
  version: string
  date: Date
}

/** Newest first: by date, then by version for releases shipped the same day (6.2.14 > 6.2.13). */
export function compareReleases(a: Release, b: Release) {
  if (b.date.getTime() !== a.date.getTime()) return b.date.getTime() - a.date.getTime()
  return compareVersions(b.version, a.version)
}

/**
 * A release's notes as plain markdown, from Fumadocs' processed markdown. That keeps each heading's
 * generated id as a trailing `[#id]` ("### Fixed 🐛 [#fixed-]") and the badges as tags - not
 * something a reader or the search box should see.
 */
export function toPlainNotes(markdown: string) {
  return markdown
    .replace(/<ChangelogBanner\s[^>]*\/>\s*/g, '')
    .replace(/\s*\[#[^\]]*\]\s*$/gm, '')
    .replace(/<TierBadge\s+tier=["'](\w)(\w*)["']\s*\/>/g, (_, first: string, rest: string) => {
      return `(${first.toUpperCase()}${rest})`
    })
    .replace(/<SignInBadge\s+type=["'](\w)(\w*)["']\s*\/>/g, (_, first: string, rest: string) => {
      return `(${first.toUpperCase()}${rest} Sign-in)`
    })
}
