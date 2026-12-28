import type { CardDef } from './GoProModal/types'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getFeatureCards, PRO_DOCS_URL } from './GoProModal/data'
import { cn } from '@heroui/react'
import Image from 'next/image'
import { CDN_BASE_URL } from '@/shared/constants'
import { useProModalStore } from '@/shared/stores/proModalStore'
import { openExternalLink } from '@/shared/utils/links'

interface AdManifest {
  count: number
  links?: Record<string, string>
}

// A picture from the CDN, or one of PRO's own features.
type Ad = { kind: 'picture'; src: string; link?: string } | { kind: 'pro'; index: number }

const ROTATE_INTERVAL_MS = 60 * 1000

// Read once for as long as the app runs. Without it there are still the PRO ones to show.
let manifest: Promise<AdManifest> | null = null
const loadManifest = () => {
  manifest ??= fetch(`${CDN_BASE_URL}/ads/manifest.json`)
    .then(response => response.json() as Promise<AdManifest>)
    .catch(error => {
      console.error('Error in (AdCard manifest fetch):', error)
      manifest = null
      return { count: 0 }
    })
  return manifest
}

// Pictures that didn't load, so they aren't picked again.
const failed = new Set<string>()

const pickFrom = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)]

// PRO's own features, pictures with a link and pictures without one each get the same share, however many
// there are of each. The plain "get PRO" picture is left out, since the features stand in for it.
function pickAd({ count, links = {} }: AdManifest, proCount: number, current: Ad | null) {
  const pictures = Array.from({ length: count }, (_, i) => ({
    kind: 'picture' as const,
    src: `${CDN_BASE_URL}/ads/${i + 1}.png`,
    link: links[i + 1],
  })).filter(
    ({ src, link }) =>
      !failed.has(src) &&
      link !== PRO_DOCS_URL &&
      !(current?.kind === 'picture' && current.src === src),
  )
  const pro = Array.from({ length: proCount }, (_, index) => ({
    kind: 'pro' as const,
    index,
  })).filter(({ index }) => !(current?.kind === 'pro' && current.index === index))
  const groups: Ad[][] = [
    pro,
    pictures.filter(({ link }) => link),
    pictures.filter(({ link }) => !link),
  ].filter(group => group.length > 0)
  return pickFrom(pickFrom(groups))
}

const ProAd = ({ card, onPress }: { card: CardDef; onPress: () => void }) => (
  <button
    className='relative size-full cursor-pointer overflow-hidden bg-[#131313] text-left text-white'
    type='button'
    onClick={onPress}
  >
    {/* The artwork is drawn for a taller card, plain at the top for the text and with its subject below.
        Here they go side by side: the plain part, enlarged, fills the card behind the text, and the
        subject fades in from the right. */}
    <Image fill alt='' className='origin-top scale-200 object-cover object-top' src={card.imgBg} />
    <span className='absolute inset-y-0 right-0 w-[56%] mask-[linear-gradient(to_right,transparent,black_45%)]'>
      <Image
        fill
        alt=''
        // The double-width artwork has its subject at the right end.
        className={cn('object-cover', card.colSpan === 2 ? 'object-right' : 'object-[50%_88%]')}
        src={card.imgBg}
      />
    </span>
    <span className='absolute inset-y-0 left-0 flex w-[54%] flex-col justify-center gap-1.5 py-3 pl-4 text-shadow-sm'>
      <span className='text-base leading-tight font-black'>{card.title}</span>
      <span className='line-clamp-4 text-xs leading-snug font-semibold text-white/90'>
        {card.description}
      </span>
    </span>
  </button>
)

// An ad among the games, on the free tier (`useShowsAds`). Fills whatever box it's given, the size of two
// game cards. Each visit shows another one, and so does a minute of staying.
export const AdCard = ({ className }: { className?: string }) => {
  const { t } = useTranslation()
  const openProModal = useProModalStore(state => state.open)
  const [ad, setAd] = useState<Ad | null>(null)
  const proCards = getFeatureCards(t)
  const proCount = proCards.length

  useEffect(() => {
    let isCancelled = false
    const next = () =>
      void loadManifest().then(loaded => {
        if (!isCancelled) setAd(current => pickAd(loaded, proCount, current))
      })
    next()
    const timer = setInterval(next, ROTATE_INTERVAL_MS)
    return () => {
      isCancelled = true
      clearInterval(timer)
    }
  }, [proCount])

  const replaceFailed = (src: string) => {
    failed.add(src)
    void loadManifest().then(loaded => setAd(current => pickAd(loaded, proCount, current)))
  }

  return (
    <div
      className={cn(
        'relative flex size-full flex-col overflow-hidden rounded-xl bg-surface',
        className,
      )}
    >
      {/* Positioned, so a picture's own size never stretches the grid's row. */}
      <div className='relative min-h-0 flex-1'>
        {ad?.kind === 'pro' && (
          <div key={ad.index} className='pro-fade-in absolute inset-0'>
            <ProAd card={proCards[ad.index]} onPress={openProModal} />
          </div>
        )}
        {ad?.kind === 'picture' && (
          <div
            key={ad.src}
            className={cn('pro-fade-in absolute inset-0', ad.link && 'cursor-pointer')}
            onClick={() => ad.link && openExternalLink(ad.link)}
          >
            {/* The picture is shown whole. This fills what's left beside it with its own colours. */}
            <Image
              fill
              alt=''
              className='scale-125 object-cover opacity-50 blur-2xl'
              src={ad.src}
              unoptimized
            />
            <Image
              fill
              alt='Advertisement'
              className='object-contain'
              src={ad.src}
              unoptimized
              onError={() => replaceFailed(ad.src)}
            />
          </div>
        )}
      </div>
      <div className='relative flex h-7 shrink-0 items-center justify-between gap-2 bg-surface px-3 text-[11px] text-muted'>
        <span>{t('dashboard.ads.label')}</span>
        <button
          className='cursor-pointer truncate font-semibold hover:text-foreground hover:underline'
          type='button'
          onClick={openProModal}
        >
          {t('dashboard.ads.remove')}
        </button>
      </div>
    </div>
  )
}
