import { useTranslation } from 'react-i18next'
import { HeroBackdrop } from './RunHero'
import { cn } from '@heroui/react'
import { useHeroArt } from '@/shared/hooks/useHeroArt'
import { useGamesListStore } from '@/shared/stores/gamesListStore'

const Backdrop = ({ appId }: { appId: number }) => (
  <>
    <HeroBackdrop appId={appId} art={useHeroArt(appId)} size='lg' />
    <div
      aria-hidden
      className='absolute inset-0 bg-[linear-gradient(90deg,rgb(11_12_14/.95)_0%,rgb(11_12_14/.8)_45%,rgb(11_12_14/.15)_85%,transparent)]'
    />
  </>
)

// Says why nothing is running, on every page whose feature is paused because another Steam session on
// the account is playing a game. Shows that game, so it's clear what everything is waiting for.
export const PausedBanner = ({ appId }: { appId: number | null }) => {
  const { t } = useTranslation()
  const name = useGamesListStore(state => state.ownedGames.find(game => game.appId === appId)?.name)

  return (
    <section
      className={cn(
        'relative flex min-h-40 shrink-0 flex-col justify-center gap-1.5 overflow-hidden rounded-2xl border bg-surface px-7 py-5',
        // Steam doesn't always say which game it is, and without its art the theme's own colors fit
        appId === null ? 'border-border' : 'border-white/10 text-white',
      )}
    >
      {appId !== null && <Backdrop appId={appId} />}
      {name && <p className='relative truncate text-sm font-semibold opacity-75'>{name}</p>}
      <h2 className='relative text-2xl font-black tracking-tight'>
        {t('dashboard.playingElsewhere.title')}
      </h2>
      <p className='relative max-w-xl text-sm opacity-90'>
        {t('dashboard.playingElsewhere.description')}
      </p>
    </section>
  )
}
