import type { DragEndEvent } from '@dnd-kit/core'
import type { BoosterList } from '../../types'
import { useTranslation } from 'react-i18next'
import { TbCalendarRepeat, TbDiamond, TbGripVertical, TbX } from 'react-icons/tb'
import { closestCenter, DndContext, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Button, Modal } from '@heroui/react'
import { GameThumbnail } from '@/shared/components/GameThumbnail'
import { InputField } from '@/shared/components/InputField'
import { ModalDragRegion } from '@/shared/components/ModalDragRegion'

interface DailyGameRowProps {
  game: BoosterList['games'][number]
  price: number | undefined
  onRemove: () => void
}

const DailyGameRow = ({ game, price, onRemove }: DailyGameRowProps) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: game.appId,
  })
  return (
    <li
      ref={setNodeRef}
      className='flex items-center gap-3 rounded-xl border border-border bg-surface p-2 pr-3'
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        zIndex: isDragging ? 1 : undefined,
        position: 'relative',
      }}
    >
      <span
        {...attributes}
        {...listeners}
        aria-label={`Move ${game.name}`}
        className='shrink-0 cursor-grab touch-none text-muted active:cursor-grabbing'
      >
        <TbGripVertical fontSize={18} />
      </span>
      <div className='w-24 shrink-0'>
        <GameThumbnail appId={game.appId} name={game.name} />
      </div>
      <span className='min-w-0 flex-1 truncate text-sm font-semibold' title={game.name}>
        {game.name}
      </span>
      {price !== undefined && (
        <span className='flex items-center gap-1 text-sm font-semibold tabular-nums'>
          <TbDiamond aria-hidden className='text-accent' fontSize={14} />
          {price.toLocaleString()}
        </span>
      )}
      <Button
        isIconOnly
        aria-label={`Remove ${game.name}`}
        size='sm'
        variant='tertiary'
        onPress={onRemove}
      >
        <TbX fontSize={16} />
      </Button>
    </li>
  )
}

interface DailyPacksModalProps {
  isOpen: boolean
  list: BoosterList
  // By app id, for the games a pack can be made for
  prices: Map<number, number>
  onChange: (list: BoosterList) => void
  onClose: () => void
}

// The games a pack is made for every day, in the order they get the gems, and how many gems to leave.
// They're added with the button on each game's card.
export const DailyPacksModal = ({
  isOpen,
  list,
  prices,
  onChange,
  onClose,
}: DailyPacksModalProps) => {
  const { t } = useTranslation()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))
  const ids = list.games.map(({ appId }) => appId)

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const [from, to] = [ids.indexOf(Number(active.id)), ids.indexOf(Number(over.id))]
    onChange({ ...list, games: arrayMove(list.games, from, to) })
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={open => !open && onClose()}>
      <Modal.Backdrop>
        <ModalDragRegion />
        <Modal.Container scroll='inside' size='lg'>
          <Modal.Dialog>
            <Modal.Header className='flex-col items-start gap-1'>
              <Modal.Heading>{t('dashboard.inventoryManager.boosters.daily')}</Modal.Heading>
              <p className='text-sm text-muted'>
                {t('dashboard.inventoryManager.boosters.dailyDescription')}
              </p>
              <Modal.CloseTrigger />
            </Modal.Header>
            <Modal.Body>
              {ids.length === 0 ? (
                <div className='flex flex-col items-center gap-2 py-10 text-muted'>
                  <TbCalendarRepeat fontSize={40} />
                  <span className='text-sm font-semibold'>{t('common.noGamesQueued')}</span>
                </div>
              ) : (
                <DndContext
                  collisionDetection={closestCenter}
                  sensors={sensors}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext items={ids} strategy={verticalListSortingStrategy}>
                    <ul className='flex flex-col gap-2'>
                      {list.games.map(game => (
                        <DailyGameRow
                          key={game.appId}
                          game={game}
                          price={prices.get(game.appId)}
                          onRemove={() =>
                            onChange({
                              ...list,
                              games: list.games.filter(({ appId }) => appId !== game.appId),
                            })
                          }
                        />
                      ))}
                    </ul>
                  </SortableContext>
                </DndContext>
              )}
            </Modal.Body>
            <Modal.Footer className='items-center justify-between gap-3'>
              <span className='text-sm font-semibold'>
                {t('dashboard.inventoryManager.boosters.keep')}
              </span>
              <InputField
                ariaLabel='Gems to keep'
                className='w-36'
                minValue={0}
                step={100}
                value={list.keepGems}
                onCommit={value => onChange({ ...list, keepGems: Math.round(value) })}
              />
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}
