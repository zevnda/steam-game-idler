import type { HistoryCounts } from '../types'
import { useTranslation } from 'react-i18next'
import { formatMetric } from '../utils/metrics'

interface RecapFanProps {
  year: number
  // Leaves the numbers out if it's not there
  total?: HistoryCounts
}

// Three small recap cards held like a hand of cards. Only a picture, so hidden from screen readers. They
// spread out when the `group` around them is pointed at.
export const RecapFan = ({ year, total }: RecapFanProps) => {
  const { i18n } = useTranslation()
  return (
    <div aria-hidden className='recap-fan'>
      <span className='recap-fan-card recap-fan-card--left'>
        {total && formatMetric('achievements', total.achievements ?? 0, i18n.language)}
      </span>
      <span className='recap-fan-card recap-fan-card--right'>
        {total && formatMetric('cards', total.cards ?? 0, i18n.language)}
      </span>
      <span className='recap-fan-card recap-fan-card--middle'>{year}</span>
    </div>
  )
}
