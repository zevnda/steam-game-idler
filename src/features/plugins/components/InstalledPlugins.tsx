import type { Plugin } from '@/shared/stores/pluginsStore'
import type { DragEndEvent } from '@dnd-kit/core'
import type { ComponentProps } from 'react'
import { TbGripVertical } from 'react-icons/tb'
import { PluginRow } from './PluginRow'
import { DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { cn } from '@heroui/react'
import { pluginUpdateFor, usePluginsStore } from '@/shared/stores/pluginsStore'

const SortableRow = (props: Omit<ComponentProps<typeof PluginRow>, 'handle'>) => {
  const { id, name } = props.plugin.manifest
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  })

  return (
    <div
      ref={setNodeRef}
      className={cn(isDragging && 'relative z-10 opacity-80')}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <PluginRow
        {...props}
        // Only this part drags, since the rest of the row is buttons.
        handle={
          <button
            aria-label={`Move ${name}`}
            className='-mr-1 -ml-1.5 cursor-grab touch-none rounded-md py-2 text-muted outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-focus active:cursor-grabbing'
            type='button'
            {...attributes}
            {...listeners}
          >
            <TbGripVertical fontSize={18} />
          </button>
        }
      />
    </div>
  )
}

interface InstalledPluginsProps {
  username: string | null
  // The approved plugin being downloaded.
  downloading: string | null
  onDetails: (pluginId: string) => void
  onUpdate: (pluginId: string) => void
}

// The installed plugins, in the order the user drags them into. The sidebar follows it.
export const InstalledPlugins = ({
  username,
  downloading,
  onDetails,
  onUpdate,
}: InstalledPluginsProps) => {
  const plugins = usePluginsStore(state => state.plugins)
  const list = usePluginsStore(state => state.list)
  const reorder = usePluginsStore(state => state.reorder)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const ids = plugins.map(({ manifest }: Plugin) => manifest.id)

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    reorder(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))))
  }

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div className='page-content flex flex-1 flex-col gap-3 overflow-y-auto'>
          {plugins.map(plugin => {
            const { id } = plugin.manifest
            return (
              <SortableRow
                key={id}
                isUpdating={downloading === id}
                plugin={plugin}
                update={pluginUpdateFor(plugin, list)}
                username={username}
                onDetails={list?.some(listed => listed.id === id) ? () => onDetails(id) : null}
                onUpdate={() => onUpdate(id)}
              />
            )
          })}
        </div>
      </SortableContext>
    </DndContext>
  )
}
