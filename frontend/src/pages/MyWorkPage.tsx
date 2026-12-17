import { useEffect, useMemo, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import {
  DndContext,
  PointerSensor,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { useAppStore } from '../store/AppStore'
import { TicketCard, TicketCardOverlay } from '../components/TicketCard'
import { TicketDetailFlyout } from '../components/TicketDetailFlyout'
import { MultiFilterDropdown } from '../components/MultiFilterDropdown'
import { IssueTypeIcon, PriorityIcon } from '../components/Badges'
import { DateRangeFilter } from '../components/DateRangeFilter'
import { useOpenTicketParam } from '../hooks/useOpenTicketParam'
import { ZoomSafeDragOverlay } from '../components/ZoomSafeDragOverlay'
import { matchesDateFilter, parseDateFilter, serializeDateFilter, type DateFilter } from '../lib/dateFilter'
import { matchesTicketSearch } from '../lib/ticketSearch'
import type { IssueType, Priority, Stage, Ticket } from '../types'

const typeOptions: { value: IssueType; label: string }[] = [
  { value: 'epic', label: 'Epics' },
  { value: 'story', label: 'Stories' },
  { value: 'task', label: 'Tasks' },
  { value: 'bug', label: 'Bugs' },
]

const priorityOptions: { value: Priority; label: string }[] = [
  { value: 'High', label: 'High' },
  { value: 'Medium', label: 'Medium' },
  { value: 'Low', label: 'Low' },
]

/** Stages are matched across projects by name, ignoring case and stray spaces. */
const stageKey = (name: string) => name.trim().toLowerCase()

type Column = { key: string; name: string; order: number }

function MyWorkColumn({
  column,
  count,
  blocked,
  dragging,
  blockedProjectName,
  children,
}: {
  column: Column
  count: number
  /** A ticket is being dragged and its project has no stage with this name. */
  blocked: boolean
  dragging: boolean
  /** Project of the ticket being dragged, named in the message shown over a blocked column. */
  blockedProjectName?: string
  children: React.ReactNode
}) {
  const { isOver, setNodeRef } = useDroppable({ id: column.key })
  const tint = !dragging
    ? 'bg-canvas-sunken'
    : blocked
      ? isOver
        ? 'bg-destructive-bg ring-2 ring-destructive-text ring-dashed'
        : 'bg-canvas-sunken opacity-60'
      : isOver
        ? 'bg-status-todo-bg ring-2 ring-focus-ring ring-dashed'
        : 'bg-canvas-sunken'

  return (
    <div className="flex flex-col flex-[1_1_340px] min-w-[320px] max-w-[440px] h-full">
      <div className="flex items-center gap-1.5 px-2 py-2 shrink-0">
        <span className="text-[11px] font-bold uppercase tracking-wide text-text-secondary truncate">{column.name}</span>
        <span className="text-[11px] font-semibold text-text-secondary bg-border-subtle rounded-full px-1.5 py-0.5 shrink-0">
          {count}
        </span>
      </div>
      <div ref={setNodeRef} className={`flex-1 min-h-0 overflow-y-auto rounded-md p-2 transition-colors ${tint}`}>
        {dragging && blocked && isOver && (
          <div className="mb-2 rounded-md border border-destructive-text/40 bg-canvas-surface px-3 py-2 text-center text-xs font-medium text-destructive-text">
            No "{column.name}" stage in project{blockedProjectName ? ` ${blockedProjectName}` : ''}
          </div>
        )}
        {children}
      </div>
    </div>
  )
}

export function MyWorkPage() {
  const { tickets, stages, projects, currentUser, moveTicket, ensureBoardStages } = useAppStore()

  // The open ticket lives in the URL (`?ticket=KEY`), so Back closes it back to this page.
  const [openTicketId, setOpenTicketId] = useOpenTicketParam(tickets)
  const [projectFilter, setProjectFilter] = useState<string[]>([])
  const [typeFilter, setTypeFilter] = useState<IssueType[]>([])
  const [priorityFilter, setPriorityFilter] = useState<Priority[]>([])
  const [search, setSearch] = useState('')
  const [activeDragId, setActiveDragId] = useState<string | null>(null)
  const [overKey, setOverKey] = useState<string | null>(null)

  // The created-date filter lives in the URL (`?created=7d`), same as the project board.
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const createdParam = searchParams.get('created')
  const dateFilter = useMemo(() => parseDateFilter(createdParam), [createdParam])
  function setDateFilter(value: DateFilter | null) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set('created', serializeDateFilter(value))
        else next.delete('created')
        return next
      },
      { replace: true, state: location.state },
    )
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])

  // Everything assigned to me, except releases, in projects that are still
  // active.
  const myTickets = useMemo(
    () =>
      tickets.filter((t) => {
        if (t.type === 'release' || !t.assignedToIds.includes(currentUser.id)) return false
        const project = projectById.get(t.projectId)
        return !!project && project.status === 'active'
      }),
    [tickets, currentUser.id, projectById],
  )

  // Tasks/bugs live on their parent story's own board; make sure each of those
  // boards is loaded so the ticket's current stage can be resolved.
  const storyBoardsNeeded = useMemo(() => {
    const seen = new Map<string, string>()
    myTickets.forEach((t) => {
      if ((t.type === 'task' || t.type === 'bug') && t.storyId) seen.set(t.storyId, t.projectId)
    })
    return Array.from(seen.entries())
  }, [myTickets])
  useEffect(() => {
    storyBoardsNeeded.forEach(([storyId, projectId]) => ensureBoardStages(projectId, storyId))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyBoardsNeeded.map(([s]) => s).join(',')])

  const stageById = useMemo(() => new Map(stages.map((s) => [s.id, s])), [stages])

  /** The stages of the board this ticket lives on: its project's, or its story's own for tasks/bugs. */
  function boardStagesOf(ticket: Ticket): Stage[] {
    const current = stageById.get(ticket.stageId)
    const owner = current ? current.ownerTicketId : null
    return stages.filter((s) => s.projectId === ticket.projectId && s.ownerTicketId === owner)
  }

  const columnKeyOf = (ticket: Ticket) => {
    const name = stageById.get(ticket.stageId)?.name
    return name ? stageKey(name) : null
  }

  const visibleTickets = useMemo(() => {
    return myTickets.filter((t) => {
      if (projectFilter.length > 0 && !projectFilter.includes(t.projectId)) return false
      if (typeFilter.length > 0 && !typeFilter.includes(t.type)) return false
      if (priorityFilter.length > 0 && !priorityFilter.includes(t.priority)) return false
      if (!matchesTicketSearch(t, search)) return false
      if (dateFilter && !matchesDateFilter(t.createdAt, dateFilter)) return false
      return true
    })
  }, [myTickets, projectFilter, typeFilter, priorityFilter, dateFilter, search])

  // One column per distinct stage name across the boards of my tickets.
  const columns = useMemo(() => {
    const byKey = new Map<string, Column>()
    myTickets.forEach((t) => {
      const current = stageById.get(t.stageId)
      const owner = current ? current.ownerTicketId : null
      stages
        .filter((s) => s.projectId === t.projectId && s.ownerTicketId === owner)
        .forEach((s) => {
          const key = stageKey(s.name)
          const existing = byKey.get(key)
          if (!existing) byKey.set(key, { key, name: s.name.trim(), order: s.order })
          else existing.order = Math.min(existing.order, s.order)
        })
    })
    return Array.from(byKey.values()).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
  }, [myTickets, stages, stageById])

  const activeTicket = activeDragId ? tickets.find((t) => t.id === activeDragId) ?? null : null
  const allowedKeys = useMemo(
    () => (activeTicket ? new Set(boardStagesOf(activeTicket).map((s) => stageKey(s.name))) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeTicket, stages, stageById],
  )
  const hoveringBlocked = !!allowedKeys && !!overKey && !allowedKeys.has(overKey)

  function handleDragStart(e: DragStartEvent) {
    setActiveDragId(String(e.active.id))
  }

  function handleDragOver(e: DragOverEvent) {
    setOverKey(e.over ? String(e.over.id) : null)
  }

  function handleDragEnd(e: DragEndEvent) {
    setActiveDragId(null)
    setOverKey(null)
    if (!e.over) return
    const ticket = tickets.find((t) => t.id === String(e.active.id))
    if (!ticket) return
    const targetKey = String(e.over.id)
    if (targetKey === columnKeyOf(ticket)) return
    // Only a stage the ticket's own project board actually has is a valid target.
    const target = boardStagesOf(ticket).find((s) => stageKey(s.name) === targetKey)
    if (!target) return
    moveTicket(ticket.id, target.id)
  }

  function handleDragCancel() {
    setActiveDragId(null)
    setOverKey(null)
  }

  const projectOptions = useMemo(() => {
    const ids = new Set(myTickets.map((t) => t.projectId))
    return projects
      .filter((p) => ids.has(p.id))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => ({ value: p.id, label: p.name }))
  }, [myTickets, projects])

  return (
    <div className="h-full flex flex-col">
      {hoveringBlocked && <style>{'* { cursor: not-allowed !important; }'}</style>}

      <div className="px-4 pt-4 pb-3 sm:px-5 border-b border-border-subtle bg-canvas-surface shrink-0">
        <div className="mb-3">
          <h1 className="text-lg font-bold text-text-primary">My Tickets</h1>
          <p className="text-sm text-text-secondary">
            Everything assigned to you across your projects. Moving a ticket here moves it on its project board too.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle">
              <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.4" />
              <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search my tickets…"
              className={`h-9 text-sm border rounded-full pl-8 pr-3 w-52 focus:bg-canvas-surface focus:border-focus-ring focus:outline-none ${
                search.trim()
                  ? 'border-brand bg-brand/5 text-brand font-medium'
                  : 'border-border-subtle bg-canvas-surface'
              }`}
            />
          </div>
          <MultiFilterDropdown
            label="Project"
            allLabel="All projects"
            values={projectFilter}
            onChange={setProjectFilter}
            options={projectOptions}
          />
          <MultiFilterDropdown
            label="Type"
            allLabel="All types"
            values={typeFilter}
            onChange={setTypeFilter}
            options={typeOptions}
            renderIcon={(v) => <IssueTypeIcon type={v} size={13} />}
          />
          <MultiFilterDropdown
            label="Priority"
            allLabel="All priorities"
            values={priorityFilter}
            onChange={setPriorityFilter}
            options={priorityOptions}
            renderIcon={(v) => <PriorityIcon priority={v} />}
          />
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} />
        </div>
      </div>

      {myTickets.length === 0 ? (
        <div className="flex-1 grid place-items-center text-center px-6">
          <div>
            <div className="text-base font-semibold text-text-secondary">Nothing is assigned to you yet</div>
            <div className="text-sm text-text-subtle mt-1">Tickets assigned to you will show up here.</div>
          </div>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={pointerWithin}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <div className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden px-4 py-4 sm:px-5">
            <div className="flex gap-3 h-full">
              {columns.map((column) => {
                const cards = visibleTickets
                  .filter((t) => columnKeyOf(t) === column.key)
                  .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
                return (
                  <MyWorkColumn
                    key={column.key}
                    column={column}
                    count={cards.length}
                    dragging={!!activeTicket}
                    blockedProjectName={activeTicket ? projectById.get(activeTicket.projectId)?.name : undefined}
                    blocked={!!allowedKeys && !allowedKeys.has(column.key)}
                  >
                    {cards.map((t) => (
                      <TicketCard key={t.id} ticket={t} onOpen={setOpenTicketId} projectName={projectById.get(t.projectId)?.name} />
                    ))}
                  </MyWorkColumn>
                )
              })}
            </div>
          </div>
          <ZoomSafeDragOverlay itemId={activeDragId}>
            {activeTicket ? (
              <TicketCardOverlay ticket={activeTicket} projectName={projectById.get(activeTicket.projectId)?.name} />
            ) : null}
          </ZoomSafeDragOverlay>
        </DndContext>
      )}

      {openTicketId && <TicketDetailFlyout ticketId={openTicketId} onClose={() => setOpenTicketId(null)} />}
    </div>
  )
}
