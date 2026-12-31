import type { CardDef } from './GoProModal/types'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getFeatureCards, PRO_DOCS_URL } from './GoProModal/data'
import { DOCS_URL, HOUSE_ADS, PARTNERSHIPS_URL } from './HouseAds'
import { cn } from '@heroui/react'
import Image from 'next/image'
import { useRouter } from 'next/router'
import { CDN_BASE_URL } from '@/shared/constants'
import { useGameCardStyleStore } from '@/shared/stores/gameCardStyleStore'
import { useProModalStore } from '@/shared/stores/proModalStore'
import { isAdTall } from '@/shared/utils/gridAd'
import { imageLoads } from '@/shared/utils/heroArt'
import { openExternalLink } from '@/shared/utils/links'

interface AdManifest {
  // Where each picture leads, by its number
  links?: Record<string, string>
}

// A partner's picture from the CDN, one of PRO's own features, or one of our other ads.
type Ad = { kind: 'picture'; src: string; link: string } | { kind: 'pro' | 'house'; index: number }

const ROTATE_INTERVAL_MS = 60 * 1000

// Read once for as long as the app runs. Without it there are still our own to show.
let manifest: Promise<AdManifest> | null = null
const loadManifest = () => {
  manifest ??= fetch(`${CDN_BASE_URL}/ads/manifest.json`)
    .then(response => response.json() as Promise<AdManifest>)
    .catch(error => {
      console.error('Error in (AdCard manifest fetch):', error)
      manifest = null
      return {}
    })
  return manifest
}

// The ad each page is showing, so that leaving the page or scrolling past the ad doesn't cut its time short.
const shown = new Map<string, { ad: Ad; until: number }>()

const shownOn = (page: string) => {
  const last = shown.get(page)
  return last && last.until > Date.now() ? last : null
}

const keyOf = (ad: Ad) => (ad.kind === 'picture' ? ad.src : `${ad.kind}-${ad.index}`)

// Pictures that didn't load, so they aren't picked again.
const failed = new Set<string>()

const pickFrom = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)]

// Pictures on the CDN that older versions show, and this one has its own ads for.
const OWN_LINKS = [PRO_DOCS_URL, DOCS_URL, PARTNERSHIPS_URL]

// How often each kind is shown, out of 100. Partners may be paying for theirs, so each of those comes up more
// often than each of our own, without taking over.
const SHARE = { pro: 45, picture: 35, house: 20 }

function pickAd({ links = {} }: AdManifest, proCount: number, page: string) {
  const current = shown.get(page)?.ad
  const pro = Array.from({ length: proCount }, (_, index) => ({ kind: 'pro' as const, index }))
  const house = HOUSE_ADS.map((_, index) => ({ kind: 'house' as const, index }))
  const pictures = Object.entries(links)
    .map(([number, link]) => ({
      kind: 'picture' as const,
      src: `${CDN_BASE_URL}/ads/${number}.png`,
      link,
    }))
    .filter(({ src, link }) => !failed.has(src) && !OWN_LINKS.includes(link))
  const groups = [pro, house, pictures]
    .map((ads: Ad[]) => ads.filter(ad => !current || keyOf(ad) !== keyOf(current)))
    .filter(ads => ads.length > 0)
  // One place in the draw for each percent. Without partners, the rest keep their shares of what's left.
  const group = pickFrom(groups.flatMap(ads => Array<Ad[]>(SHARE[ads[0].kind]).fill(ads)))
  // Not one that's on another page too, unless all of its kind are. The kind is picked first, so that kinds
  // with only a few ads don't lose any of their share to this.
  const elsewhere = new Set(
    [...shown.keys()].map(other => shownOn(other)).map(on => on && keyOf(on.ad)),
  )
  const fresh = group.filter(ad => !elsewhere.has(keyOf(ad)))
  return pickFrom(fresh.length > 0 ? fresh : group)
}

// Only an ad that's ready to be seen: a picture that's still loading would pop in after the rest.
async function nextAd(proCount: number, page: string) {
  const loaded = await loadManifest()
  while (true) {
    const ad = pickAd(loaded, proCount, page)
    if (ad.kind !== 'picture' || (await imageLoads(ad.src))) return ad
    failed.add(ad.src)
  }
}

// Longer than any in English. Some translations are, and they still have to fit on two lines.
const LONG_TITLE = 38

// The artwork is drawn for a 300x350 card: plain at the top for the text, with its subject in the lower 60%.
const ProAd = ({ card, onPress }: { card: CardDef; onPress: () => void }) => {
  const isTall = isAdTall(useGameCardStyleStore(state => state.style))
  // There's no room beside the text in a box that's almost square
  const layout = card.adLayout ?? (isTall ? 'poster' : 'right')

  return (
    <button
      className='@container relative size-full cursor-pointer overflow-hidden bg-[#131313] text-left text-white'
      type='button'
      onClick={onPress}
    >
      {layout === 'right' ? (
        <>
          {/* The plain part, enlarged, fills the card behind the text. The subject goes beside it, large, and
              fades out towards the text. */}
          <Image
            fill
            alt=''
            className='origin-top scale-200 object-cover object-top'
            src={card.imgBg}
          />
          <span className='absolute right-0 bottom-0 aspect-600/430 w-[57%] mask-[linear-gradient(to_right,transparent,black_22%),linear-gradient(transparent,black_18%)] mask-intersect'>
            <Image fill alt='' className='object-cover object-bottom' src={card.imgBg} />
          </span>
        </>
      ) : (
        <>
          <Image fill alt='' className='object-cover object-[100%_60%]' src={card.imgBg} />
          {layout === 'poster' && (
            <span className='absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-black/85 via-black/60 to-transparent' />
          )}
        </>
      )}
      <span className='relative flex size-full flex-col gap-1.5 p-3.5 text-shadow-sm'>
        {/* The padding is for letters like "g", which the clamp would cut off */}
        <span
          className={cn(
            '-mb-[0.12em] line-clamp-2 shrink-0 pb-[0.12em] font-black tracking-tight',
            card.title.length > LONG_TITLE
              ? 'text-[clamp(1rem,5.8cqi,1.5rem)]/[1.05]'
              : 'text-[clamp(1.2rem,7.4cqi,1.9rem)]/[1.05]',
          )}
        >
          {card.title}
        </span>
        <span
          className={cn(
            'text-[clamp(0.8rem,4.1cqi,1rem)] leading-tight font-semibold text-white/95',
            layout === 'right' ? 'line-clamp-6 w-[41%]' : isTall ? 'line-clamp-4' : 'line-clamp-3',
            layout === 'poster' && 'mt-auto',
          )}
        >
          {card.description}
        </span>
      </span>
    </button>
  )
}

const HouseAd = ({ index }: { index: number }) => {
  const Content = HOUSE_ADS[index]
  return <Content />
}

const PictureAd = ({ ad: { src, link } }: { ad: Extract<Ad, { kind: 'picture' }> }) => (
  <div className='absolute inset-0 cursor-pointer' onClick={() => openExternalLink(link)}>
    {/* The picture is shown whole. This fills what's left beside it with its own colours. */}
    <Image
      fill
      alt=''
      className='scale-125 object-cover opacity-50 blur-2xl'
      src={src}
      unoptimized
    />
    <Image fill alt='Advertisement' className='object-contain' src={src} unoptimized />
  </div>
)

// An ad among the games, on the free tier (`useShowsAds`). Fills whatever box it's given, the size of two
// game cards. Each page has its own, which changes every minute.
export const AdCard = ({ className }: { className?: string }) => {
  const { t } = useTranslation()
  const { pathname } = useRouter()
  // Stays the page it's on: the path changes a moment before the page does
  const [page] = useState(pathname)
  const openProModalWithTier = useProModalStore(state => state.openWithTier)
  // `previous` stays underneath while the next one fades in over it. There's none when the page opens, so the
  // ad is simply there then, like the games around it.
  const [{ ad, previous }, setAds] = useState<{ ad: Ad | null; previous: Ad | null }>(() => ({
    ad: shownOn(page)?.ad ?? null,
    previous: null,
  }))
  const proCards = getFeatureCards(t)
  const proCount = proCards.length

  const showNext = (next: Ad) =>
    setAds(({ ad: current, previous: before }) =>
      current && keyOf(current) === keyOf(next)
        ? { ad: current, previous: before }
        : { ad: next, previous: current },
    )

  useEffect(() => {
    let isCancelled = false
    let timer: ReturnType<typeof setTimeout>
    const show = async () => {
      let current = shownOn(page)
      if (!current) {
        const ad = await nextAd(proCount, page)
        if (isCancelled) return
        current = { ad, until: Date.now() + ROTATE_INTERVAL_MS }
        shown.set(page, current)
      }
      showNext(current.ad)
      timer = setTimeout(show, current.until - Date.now())
    }
    void show()
    return () => {
      isCancelled = true
      clearTimeout(timer)
    }
  }, [page, proCount])

  return (
    <div
      className={cn(
        'relative flex size-full flex-col overflow-hidden rounded-xl bg-surface',
        className,
      )}
    >
      {/* Positioned, so a picture's own size never stretches the grid's row. */}
      <div className='relative min-h-0 flex-1'>
        {[previous, ad].map(
          layer =>
            layer && (
              <div
                key={keyOf(layer)}
                className={cn(
                  'absolute inset-0 bg-surface',
                  layer === ad && previous && 'pro-fade-in',
                )}
                inert={layer === previous}
              >
                {layer.kind === 'pro' && (
                  <ProAd
                    card={proCards[layer.index]}
                    onPress={() => openProModalWithTier(proCards[layer.index].tier)}
                  />
                )}
                {layer.kind === 'house' && <HouseAd index={layer.index} />}
                {layer.kind === 'picture' && <PictureAd ad={layer} />}
              </div>
            ),
        )}
      </div>
      <div className='relative flex h-7 shrink-0 items-center justify-between gap-2 bg-surface px-3 text-[11px] text-muted'>
        <span>{t('dashboard.ads.label')}</span>
        <button
          className='cursor-pointer truncate font-semibold hover:text-foreground hover:underline'
          type='button'
          onClick={() => openProModalWithTier('casual')}
        >
          {t('dashboard.ads.remove')}
        </button>
      </div>
    </div>
  )
}
