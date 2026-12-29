import type { RankedPlayer } from '../types'
import type { BoardStyle } from '../utils/metrics'
import { useTranslation } from 'react-i18next'
import { PlayerPicture } from './PlayerParts'
import { cn } from '@heroui/react'
import { metricColors } from '@/features/stats/utils/metrics'
import { TrophyIcon } from '@/shared/icons'

const MOST_PICTURES = 3

// Who's on a board the user isn't on, so that it doesn't look empty when it's only missing them
const Others = ({ ranked }: { ranked: RankedPlayer[] }) => {
  const { i18n } = useTranslation()
  const more = ranked.length - MOST_PICTURES

  if (ranked.length === 0) {
    return (
      <span className='flex size-6 items-center justify-center rounded-full border border-dashed border-foreground/35 text-foreground/55'>
        <TrophyIcon fontSize={13} />
      </span>
    )
  }

  return (
    <span className='flex items-center'>
      {ranked.slice(0, MOST_PICTURES).map(player => (
        <PlayerPicture
          key={player.id}
          className='bg-surface not-first:-ml-2'
          player={player}
          size={24}
        />
      ))}
      {more > 0 && (
        <span className='ml-1.5 text-xs font-bold text-foreground/70 tabular-nums'>
          {`+${new Intl.NumberFormat(i18n.language, { notation: 'compact' }).format(more)}`}
        </span>
      )}
    </span>
  )
}

interface BoardTileProps {
  style: BoardStyle
  ranked: RankedPlayer[]
  myId: string | null
  isSelected: boolean
  isLoading: boolean
  onSelect: () => void
}

// Opens a board, and shows the user's place on it or who else is there
export const BoardTile = ({
  style,
  ranked,
  myId,
  isSelected,
  isLoading,
  onSelect,
}: BoardTileProps) => {
  const { t } = useTranslation()
  const mine = ranked.find(player => player.id === myId)

  return (
    <button
      aria-pressed={isSelected}
      className={cn(
        'stats-tile group relative flex min-h-18 cursor-pointer flex-col justify-between gap-1 overflow-hidden rounded-2xl p-3 text-left outline-none',
        'transition-[translate,box-shadow] duration-300 ease-out hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-focus',
        isSelected && 'stats-tile--selected',
      )}
      style={metricColors(style)}
      type='button'
      onClick={onSelect}
    >
      <style.Icon
        className='pointer-events-none absolute -right-3 -bottom-3 rotate-12 text-(--metric-to) opacity-20 transition-[scale] duration-300 group-hover:scale-110'
        fontSize={62}
      />
      <span className='text-[13px] leading-tight font-semibold text-foreground/85'>
        {t(style.labelKey)}
      </span>
      {/* As tall as the pictures, so that the tiles don't differ or jump once the boards are there */}
      <span className='relative flex h-6 items-center'>
        {mine ? (
          <span className='text-xl leading-none font-black tabular-nums'>{`#${mine.place}`}</span>
        ) : (
          !isLoading && <Others ranked={ranked} />
        )}
      </span>
    </button>
  )
}
