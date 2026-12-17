import { useDroppable } from '@dnd-kit/core'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useState, type ReactNode } from 'react'
import type { Stage } from '../types'
import { useAppStore } from '../store/AppStore'
import { readPageZoom } from '../lib/pageZoom'

export const columnDragId = (stageId: string) => `col-${stageId}`
export const stageIdFromColumnDragId = (dragId: string) => dragId.slice(4)

export function StageColumn({
  stage,
  count,
  canManage,
  children,
}: {
  stage: Stage
  count: number
  canManage: boolean
  children: ReactNode
}) {
  const { isOver, setNodeRef } = useDroppable({ id: stage.id })
  const { renameStage, removeStage } = useAppStore()
  const [menuOpen, setMenuOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(stage.name)

  const {
    attributes,
    listeners,
    setNodeRef: setSortableRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: columnDragId(stage.id), disabled: !canManage })

  // dnd-kit measures in screen pixels, but a translate applied under the page's
  // `zoom` is scaled again — so as the other columns slide aside during a reorder
  // they'd only cover 90% of the distance and stop short of their slots.
  const [zoom] = useState(readPageZoom)

  const columnStyle = {
    transform: CSS.Transform.toString(transform && { ...transform, x: transform.x / zoom, y: transform.y / zoom }),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <div
      ref={setSortableRef}
      style={columnStyle}
      className="flex flex-col flex-[1_1_340px] min-w-[320px] max-w-[440px] h-full"
    >
      <div className="flex items-center justify-between px-2 py-2 shrink-0">
        {editing ? (
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => {
              setEditing(false)
              if (name.trim()) renameStage(stage.id, name.trim())
              else setName(stage.name)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                setName(stage.name)
                setEditing(false)
              }
            }}
            className="text-[11px] font-bold uppercase tracking-wide bg-canvas-surface border border-focus-ring rounded px-1.5 py-0.5 w-32"
          />
        ) : (
          <div
            {...(canManage ? { ...attributes, ...listeners } : {})}
            className={`flex items-center gap-1.5 min-w-0 flex-1 py-1 -my-1 rounded select-none touch-none ${
              canManage ? 'cursor-grab active:cursor-grabbing' : ''
            }`}
            title={canManage ? 'Drag to reorder stage' : undefined}
          >
            {canManage && (
              <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" className="text-text-subtle shrink-0">
                <circle cx="2.5" cy="2" r="1" />
                <circle cx="7.5" cy="2" r="1" />
                <circle cx="2.5" cy="5" r="1" />
                <circle cx="7.5" cy="5" r="1" />
                <circle cx="2.5" cy="8" r="1" />
                <circle cx="7.5" cy="8" r="1" />
              </svg>
            )}
            <span className="text-[11px] font-bold uppercase tracking-wide text-text-secondary truncate">
              {stage.name}
            </span>
            <span className="text-[11px] font-semibold text-text-secondary bg-border-subtle rounded-full px-1.5 py-0.5 shrink-0">
              {count}
            </span>
          </div>
        )}
        {canManage && !editing && (
          <div className="relative shrink-0">
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className="w-6 h-6 rounded grid place-items-center text-text-subtle hover:bg-canvas-sunken hover:text-text-primary transition-colors"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
                <circle cx="8" cy="3" r="1.4" />
                <circle cx="8" cy="8" r="1.4" />
                <circle cx="8" cy="13" r="1.4" />
              </svg>
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 top-full mt-1 w-40 bg-canvas-surface rounded-md flyout-shadow border border-border-subtle py-1 z-50">
                  <button
                    onClick={() => {
                      setEditing(true)
                      setMenuOpen(false)
                    }}
                    className="w-full text-left px-3 py-1.5 text-sm text-text-primary hover:bg-canvas-base"
                  >
                    Rename stage
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false)
                      removeStage(stage.id)
                    }}
                    className="w-full text-left px-3 py-1.5 text-sm text-destructive-text hover:bg-destructive-bg"
                  >
                    Delete stage
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
      <div
        ref={setNodeRef}
        className={`flex-1 min-h-0 overflow-y-auto rounded-md p-2 transition-colors ${
          isOver ? 'bg-status-todo-bg ring-2 ring-focus-ring ring-dashed' : 'bg-canvas-sunken'
        }`}
      >
        {children}
      </div>
    </div>
  )
}
