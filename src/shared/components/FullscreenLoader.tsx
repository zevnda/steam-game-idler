import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@heroui/react'
import { SplashScreen } from '@/shared/components/SplashScreen'

const FADE_MS = 250
// Most starts are over well before this, and then a text would only flash by
const SHOW_TEXT_AFTER_MS = 5000

interface FullscreenLoaderProps {
  visible: boolean
  // It's waiting for Steam, which it says when that takes longer than usual
  isSigningIn?: boolean
}

// App-launch splash screen - see SplashScreen for the shared shell (animated backdrop + wordmark)
// this and UpdateLoader both compose. Unlike `main`, this owns its own fade-out/unmount timing
// internally off a single `visible` prop instead of a global loaderStore that other features
// (there, useInit and useCheckForUpdates) both raced to mutate. A caller just flips `visible` off
// once its real work is done; nothing else needs to coordinate.
export const FullscreenLoader = ({ visible, isSigningIn = false }: FullscreenLoaderProps) => {
  const { t } = useTranslation()
  const [isSlow, setIsSlow] = useState(false)
  const [shouldRender, setShouldRender] = useState(visible)
  const [fadeOut, setFadeOut] = useState(!visible)

  useEffect(() => {
    if (visible) {
      setShouldRender(true)
      setFadeOut(false)
      return
    }

    setFadeOut(true)
    const timeout = setTimeout(() => setShouldRender(false), FADE_MS)
    return () => clearTimeout(timeout)
  }, [visible])

  useEffect(() => {
    if (!visible || !isSigningIn) return
    const timeout = setTimeout(() => setIsSlow(true), SHOW_TEXT_AFTER_MS)
    return () => clearTimeout(timeout)
  }, [visible, isSigningIn])

  if (!shouldRender) return null

  return (
    // No spinner of its own: SplashScene's mark (its orbiting ring) already shows it's loading.
    <SplashScreen
      className={cn('transition-opacity duration-250', {
        'pointer-events-none opacity-0': fadeOut,
        'opacity-100': !fadeOut,
      })}
    >
      {/* No height of its own, so the logo doesn't move when it appears */}
      <p
        role='status'
        className={cn('h-0 text-sm text-white/60 transition-opacity duration-500', {
          'opacity-0': !isSlow,
        })}
      >
        {isSlow && t('startup.signingIn')}
      </p>
    </SplashScreen>
  )
}
