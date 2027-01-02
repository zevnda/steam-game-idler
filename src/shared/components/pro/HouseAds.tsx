import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@heroui/react'
import Image from 'next/image'
import { BookIcon, MegaphoneIcon } from '@/shared/icons'
import { openExternalLink } from '@/shared/utils/links'

const PARTNERSHIPS_EMAIL = 'partnerships@steamgameidler.com'
export const PARTNERSHIPS_URL = `mailto:${PARTNERSHIPS_EMAIL}`
export const DOCS_URL = 'https://steamgameidler.com/docs'

const HouseAd = ({
  href,
  scene,
  className,
  children,
}: {
  href: string
  scene: string
  className?: string
  children: ReactNode
}) => (
  <button
    className={cn(
      '@container relative size-full cursor-pointer overflow-hidden text-left',
      className,
    )}
    type='button'
    onClick={() => openExternalLink(href)}
  >
    <Image fill alt='' className='object-cover object-bottom-right' src={scene} />
    {children}
  </button>
)

// An empty billboard above a city, for whoever wants their ad here
const AdvertiseAd = () => {
  const { t } = useTranslation()
  return (
    <HouseAd className='bg-[#1b1147]' href={PARTNERSHIPS_URL} scene='/ads/billboard.svg'>
      <span className='relative flex size-full flex-col items-center px-4 pt-3 pb-3.5'>
        <span className='flex w-3/5 shrink-0 justify-between'>
          {[0, 1, 2].map(lamp => (
            <span key={lamp} className='flex flex-col items-center'>
              <span className='h-1.5 w-5 rounded-t-full bg-[#ffe9b0] shadow-[0_3px_14px_5px_rgb(255_222_140/0.65)]' />
              <span className='h-2 w-0.5 bg-[#1a0d2e]' />
            </span>
          ))}
        </span>
        <span className='flex min-h-0 w-full flex-1 items-center justify-center rounded-md border-4 border-[#1a0d2e] bg-linear-to-b from-white to-[#ffeccb] p-1.5 shadow-[0_6px_20px_rgb(0_0_0/0.35)]'>
          <span className='flex size-full items-center justify-center rounded-xs border-2 border-dashed border-[#7a2a7c]/35 px-2 text-center'>
            <span className='line-clamp-2 pb-[0.12em] text-[clamp(1.5rem,10.5cqi,2.75rem)]/[1.02] font-black tracking-tight text-balance text-[#2a1250]'>
              {t('dashboard.ads.advertise')}
            </span>
          </span>
        </span>
        {/* What it stands on */}
        <span className='flex h-3.5 w-2/5 shrink-0 justify-between'>
          <span className='w-1.5 bg-[#1a0d2e]' />
          <span className='w-1.5 bg-[#1a0d2e]' />
        </span>
        <span className='flex max-w-full shrink-0 items-center gap-1.5 rounded-full bg-[#ffd15c] px-2.5 py-1.5 text-[clamp(0.6rem,3.8cqi,0.85rem)] font-extrabold text-[#2a1250] shadow-md'>
          {/* The address matters more when there's only room for one */}
          <MegaphoneIcon className='shrink-0 @max-[17rem]:hidden' fontSize={14} />
          <span className='truncate'>{PARTNERSHIPS_EMAIL}</span>
        </span>
      </span>
    </HouseAd>
  )
}

const DocsAd = () => {
  const { t } = useTranslation()
  return (
    <HouseAd className='bg-[#d5f0ff]' href={DOCS_URL} scene='/ads/life-buoy.svg'>
      <span className='relative flex size-full flex-col items-start gap-1.5 p-3.5 text-[#0b2f52]'>
        <span className='mb-[-0.12em] line-clamp-2 shrink-0 pb-[0.12em] text-[clamp(1.5rem,10cqi,2.6rem)]/[1.02] font-black tracking-tight'>
          {t('common.needHelp')}
        </span>
        <span className='line-clamp-4 w-[52%] text-[clamp(0.8rem,4.4cqi,1.05rem)] leading-tight font-bold'>
          {t('dashboard.ads.docs')}
        </span>
        <span className='mt-auto flex max-w-full items-center gap-1.5 rounded-full bg-[#0b2f52] px-3.5 py-2 text-[clamp(0.75rem,4cqi,0.95rem)] font-extrabold text-white shadow-md'>
          <BookIcon className='shrink-0' fontSize={15} />
          <span className='truncate'>{t('menu.guide')}</span>
        </span>
      </span>
    </HouseAd>
  )
}

// SGI's own ads that aren't about PRO
export const HOUSE_ADS = [AdvertiseAd, DocsAd]
