import { useTranslation } from 'react-i18next'
import Image from 'next/image'
import { ArrowRightIcon } from '@/shared/icons'
import { openExternalLink } from '@/shared/utils/links'

const DOCS_URL = 'https://steamgameidler.com/docs/plugins'

// The first card in Browse, for people who'd like to make a plugin. Looks like the Go Pro modal's
// feature cards (FeatureCard.tsx), so its colours are fixed in every theme.
export const CreatePluginCard = () => {
  const { t } = useTranslation()
  return (
    <button
      className='group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl bg-[#1d1147] p-4.5 text-left text-white outline-none focus-visible:ring-2 focus-visible:ring-focus'
      type='button'
      onClick={() => openExternalLink(DOCS_URL)}
    >
      <Image
        fill
        alt=''
        className='object-cover object-right transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none'
        src='/plugins/create.svg'
      />
      <span className='relative max-w-[75%] text-lg leading-tight font-black'>
        {t('dashboard.plugins.create.title')}
      </span>
      <span className='relative mt-1.5 max-w-[62%] flex-1 text-sm font-medium text-white/80'>
        {t('dashboard.plugins.create.description')}
      </span>
      <span className='relative mt-3 flex items-center gap-1.5 self-start rounded-full bg-black/30 px-3 py-1.5 text-xs font-bold tracking-wide uppercase backdrop-blur-sm transition-colors group-hover:bg-black/50'>
        {t('common.learnMore')}
        <ArrowRightIcon className='size-2.5' />
      </span>
    </button>
  )
}
