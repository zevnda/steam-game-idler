import { readFileSync } from 'node:fs'
import path from 'node:path'
import { PathUtils } from 'fumadocs-core/source'
import { changelog } from '@/lib/source'

/** `a` vs `b` as `major.minor.patch`: negative when `a` is older, positive when newer. */
export function compareVersions(a: string, b: string) {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return (pa[i] ?? 0) - (pb[i] ?? 0)
  }
  return 0
}

/**
 * The desktop app version currently live, read from the repo root's `latest.json` at build time.
 * That file only changes when a release's version-bump PR is merged (release.yml regenerates it),
 * which is the same moment the update goes out to users - so it's the one signal for "this
 * version has shipped". vercel.json's `ignoreCommand` also watches it, so that merge rebuilds the
 * site even though it touches nothing under docs/.
 *
 * Throws rather than falling back: guessing would either leak unreleased notes or hide every
 * release, and a failed build keeps the previous deploy live instead.
 */
function getReleasedVersion() {
  const file = path.join(process.cwd(), '..', 'latest.json')
  const { version } = JSON.parse(readFileSync(file, 'utf8')) as { version?: unknown }
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`${file} has no valid "version" - can't tell which changelogs are released`)
  }
  return version
}

/** A changelog entry's version, from its file name (`changelogs/6.6.1.mdx` -> `6.6.1`). */
export function getChangelogVersion(page: { path: string }) {
  return PathUtils.basename(page.path, PathUtils.extname(page.path))
}

/**
 * Changelog entries for versions that have actually been released. Entries are often written and
 * merged ahead of their release; those stay off the public site until the version ships.
 * `next dev` shows every entry so an upcoming one can be proofread, like blog drafts.
 *
 * Use this for anything public (/changelog, its RSS feed). The (embed) `/changelog/[slug]` page
 * deliberately doesn't: it's noindex, out of the sitemap and linked from nowhere on the site, and
 * building it ahead of time means the desktop app's ChangelogModal never hits a 404 in the minutes
 * between an update going live and this site's rebuild finishing.
 */
export function getReleasedChangelogPages() {
  const pages = changelog.getPages()
  if (process.env.NODE_ENV === 'development') return pages
  const released = getReleasedVersion()
  return pages.filter(page => compareVersions(getChangelogVersion(page), released) <= 0)
}
