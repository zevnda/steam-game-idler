import type { ReactNode } from 'react'
import { Logo } from './Logo'
import { DOCS_ICONS } from '@/lib/docsIcons'

interface ChangelogBannerProps {
  title: string
  /** A feature with a look of its own. Without one it's SGI's black with the rainbow edge */
  theme?: keyof typeof THEMES
  /** For the standard look: the feature's icon, by its name in lib/docsIcons.ts. SGI's logo if left out */
  icon?: string
}

const Puff = ({ className }: { className: string }) => (
  <svg aria-hidden className={`pointer-events-none absolute ${className}`} viewBox='0 0 400 190'>
    <path
      d='M95 66a52 52 0 0 1 4 0 68 68 0 0 1 117-41 60 60 0 0 1 80 33 55 55 0 0 1 14 109l-5 1H95a52 52 0 0 1 0-102Z'
      fill='url(#changelog-cloud)'
    />
  </svg>
)

// The sky of the app's Cloud page
const CloudArt = () => (
  <>
    <svg aria-hidden className='absolute size-0'>
      <defs>
        <linearGradient id='changelog-cloud' x1='0' x2='0' y1='0' y2='1'>
          <stop offset='0.3' stopColor='#fff' />
          <stop offset='1' stopColor='#cfe6fb' />
        </linearGradient>
      </defs>
    </svg>
    {/* Far away, and they move */}
    <Puff className='changelog-banner__drift top-[9%] left-[47%] w-16 opacity-50 max-sm:w-12' />
    <Puff className='changelog-banner__drift changelog-banner__drift--slow top-[34%] left-[62%] w-10 opacity-40 max-sm:left-[58%] max-sm:w-9' />
    <Puff className='changelog-banner__drift changelog-banner__drift--slow top-[20%] right-[3%] w-20 opacity-50 max-sm:w-14' />
    <Puff className='changelog-banner__drift top-[6%] left-[14%] w-12 opacity-35' />
    {/* Along the bottom, the near ones last. Every other one is turned around, or they look copied */}
    <Puff className='-bottom-9 left-[16%] -scale-x-100 w-40 opacity-70 max-sm:w-32' />
    <Puff className='-bottom-10 left-[52%] -scale-x-100 w-44 opacity-75 max-sm:left-[44%] max-sm:w-36' />
    <Puff className='changelog-banner__drift -bottom-8 left-[-8%] w-44 opacity-90 max-sm:w-36' />
    <Puff className='changelog-banner__drift changelog-banner__drift--slow -bottom-14 left-[33%] w-48 opacity-90 max-sm:left-[28%] max-sm:w-36' />
    <Puff className='right-[3%] -bottom-10 w-60 max-sm:right-[-3%] max-sm:-bottom-7 max-sm:w-44' />
    <span aria-hidden className='changelog-banner__tile'>
      <Logo className='size-[60%]! text-white' />
    </span>
    <Puff className='changelog-banner__drift right-[-12%] -bottom-12 w-52 max-sm:-bottom-10 max-sm:w-36' />
  </>
)

// A new look is one line here, and its background in globals.css (`.changelog-banner--<name>`)
const THEMES = { cloud: CloudArt } satisfies Record<string, () => ReactNode>

/**
 * A banner for the top of a changelog entry, for a release with something big in it. Only for where a page
 * is drawn: the RSS feed, the search index (`toPlainNotes`) and the Discord post
 * (scripts/discord-changelog.mjs) leave it out, so it can't say anything the notes below don't.
 */
export default function ChangelogBanner({ title, theme, icon }: ChangelogBannerProps) {
  const Art = theme && THEMES[theme]
  const Icon = icon && DOCS_ICONS[icon]
  // Fails the build, instead of a release going out with a hole in its banner
  if (icon && !Icon) throw new Error(`Changelog banner: no icon "${icon}" in lib/docsIcons.ts`)
  return (
    <div className={`changelog-banner changelog-banner--${theme ?? 'standard'} not-prose`}>
      {Art ? (
        <Art />
      ) : (
        <span aria-hidden className='changelog-banner__icon'>
          {Icon ? <Icon /> : <Logo className='size-full! text-white' />}
        </span>
      )}
      <p className='changelog-banner__title'>{title}</p>
    </div>
  )
}
