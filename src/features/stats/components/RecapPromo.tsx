import type { HistoryCounts } from '../types'
import { useTranslation } from 'react-i18next'
import { TbPlayerPlayFilled } from 'react-icons/tb'
import { RecapFan } from './RecapFan'
import { Button } from '@heroui/react'
import { useRecapStore } from '@/shared/stores/recapStore'

interface RecapPromoProps {
  year: number
  total: HistoryCounts
}

// Opens the yearly recap from the Statistics page.
export const RecapPromo = ({ year, total }: RecapPromoProps) => {
  const { t } = useTranslation()
  const openRecap = useRecapStore(state => state.open)

  return (
    <section className='recap-night group relative flex shrink-0 flex-col items-center justify-between gap-4 overflow-hidden rounded-3xl p-6 text-center text-white @4xl:w-72'>
      <div className='relative mt-2 h-44 w-full'>
        <RecapFan total={total} year={year} />
      </div>
      <h3 className='text-lg leading-snug font-extrabold'>
        {t('dashboard.stats.recap.ready', { year })}
      </h3>
      <Button className='bg-white text-black hover:bg-white/85' onPress={openRecap}>
        <TbPlayerPlayFilled fontSize={16} />
        {t('dashboard.plugins.view')}
      </Button>
    </section>
  )
}
