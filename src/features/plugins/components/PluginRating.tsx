import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ratePlugin } from '../utils/pluginStats'
import { cn, toast, Typography } from '@heroui/react'
import { StarEmptyIcon, StarIcon } from '@/shared/icons'
import { usePluginsStore } from '@/shared/stores/pluginsStore'

const STARS = [1, 2, 3, 4, 5]

// For someone who has the plugin. Rating again replaces the stars they gave before.
export const PluginRating = ({ pluginId }: { pluginId: string }) => {
  const { t } = useTranslation()
  const saved = usePluginsStore(state => state.ratings[pluginId]) ?? 0
  const [pointedAt, setPointedAt] = useState(0)
  const [sending, setSending] = useState(0)
  const shown = sending || pointedAt || saved

  const rate = async (stars: number) => {
    setSending(stars)
    try {
      await ratePlugin(pluginId, stars)
      toast.success(t('dashboard.plugins.rated'))
    } catch {
      toast.danger(t('dashboard.plugins.rateFailed'))
    }
    setSending(0)
  }

  return (
    <div className='flex flex-col gap-2'>
      <Typography type='body-sm' weight='semibold'>
        {t(saved ? 'dashboard.plugins.yourRating' : 'dashboard.plugins.rate')}
      </Typography>
      <div className='-ml-1 flex w-fit' onMouseLeave={() => setPointedAt(0)}>
        {STARS.map(star => {
          const Icon = star <= shown ? StarIcon : StarEmptyIcon
          return (
            <button
              key={star}
              aria-label={`${star} out of 5`}
              aria-pressed={star === saved}
              className='cursor-pointer rounded-md p-1 outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-default'
              disabled={sending > 0}
              type='button'
              onClick={() => rate(star)}
              onMouseEnter={() => setPointedAt(star)}
            >
              <Icon
                className={cn(
                  'transition-colors',
                  star <= shown ? 'text-[#ffc700]' : 'text-muted',
                  sending > 0 && 'opacity-50',
                )}
                fontSize={24}
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}
