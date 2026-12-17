import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, horizontalListSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { useAppStore } from '../store/AppStore'
import { StageColumn, columnDragId, stageIdFromColumnDragId } from '../components/StageColumn'
import { TicketCard, TicketCardOverlay } from '../components/TicketCard'
import { TicketDetailFlyout } from '../components/TicketDetailFlyout'
import { NewTicketModal } from '../components/NewTicketModal'
import { ImportTicketsModal } from '../components/ImportTicketsModal'
import { ProjectPeoplePanel } from '../components/ProjectPeoplePanel'
import { FilterDropdown } from '../components/FilterDropdown'
import { MultiFilterDropdown } from '../components/MultiFilterDropdown'
import { IconArchive, IconReopen } from '../components/ActionIcons'
import { TicketListView } from '../components/TicketListView'
import { ProjectReportsView } from '../components/ProjectReportsView'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { IssueTypeBadge, IssueTypeIcon, PriorityIcon, PriorityBadge } from '../components/Badges'
import { AvatarStack } from '../components/Avatar'
import { DateRangeFilter } from '../components/DateRangeFilter'
import { useOpenTicketParam } from '../hooks/useOpenTicketParam'
import { BoardColumnsSkeleton } from '../components/PageSkeletons'
import { ZoomSafeDragOverlay } from '../components/ZoomSafeDragOverlay'
import { matchesDateFilter, parseDateFilter, serializeDateFilter, type DateFilter } from '../lib/dateFilter'
import { buildFinalStageIds } from '../lib/reports'
import { isTicketKeyQuery, keyMatches, matchesTicketSearch } from '../lib/ticketSearch'
import type { IssueType, Priority, Ticket } from '../types'

type BoardScope = 'story' | 'epic' | 'task' | 'bug'

const allScopes: BoardScope[] = ['story', 'epic', 'task', 'bug']
const DEFAULT_SCOPES: BoardScope[] = ['story']

type TicketRelation = 'all' | 'reported' | 'assigned' | 'created'

const relationOptions: { value: TicketRelation; label: string }[] = [
  { value: 'all', label: 'All tickets' },
  { value: 'reported', label: 'Reported to me' },
  { value: 'assigned', label: 'Assigned to me' },
  { value: 'created', label: 'Created by me' },
]

/** `?type=` — a comma list of types, or `all` for no Type filter; anything else falls back to Stories. */
function scopesFromParam(raw: string | null): BoardScope[] {
  if (raw === null) return DEFAULT_SCOPES
  if (raw === 'all') return []
  const picked = raw.split(',').filter((s): s is BoardScope => allScopes.includes(s as BoardScope))
  return picked.length > 0 ? picked : DEFAULT_SCOPES
}

type StatusFilter = 'all' | 'pending' | 'done'

function parseStatusFilter(raw: string | null): StatusFilter {
  return raw === 'pending' || raw === 'done' ? raw : 'all'
}

const scopeOptions: { value: BoardScope; label: string }[] = [
  { value: 'story', label: 'Stories' },
  { value: 'epic', label: 'Epics' },
  { value: 'task', label: 'Tasks' },
  { value: 'bug', label: 'Bugs' },
]

/** Walks a ticket's epic/story chain to find the release its epic is tagged with. */
function releaseIdForTicket(t: Ticket, all: Ticket[]): string | null {
  if (t.type === 'epic') return t.releaseId
  if (t.type === 'story') {
    const epic = t.epicId ? all.find((e) => e.id === t.epicId) : undefined
    return epic?.releaseId ?? null
  }
  if (t.type === 'task' || t.type === 'bug') {
    const story = t.storyId ? all.find((s) => s.id === t.storyId) : undefined
    const epic = story?.epicId ? all.find((e) => e.id === story.epicId) : undefined
    return epic?.releaseId ?? null
  }
  return null
}

function EmptyStagePlaceholder() {
  return (
    <div className="flex flex-col items-center text-center px-4 py-8">
      <div className="w-12 h-12 rounded-full bg-brand/10 text-brand grid place-items-center mb-3">
        <svg width="22" height="22" viewBox="0 0 20 20" fill="none">
          <rect x="4" y="4" width="12" height="3.2" rx="1" fill="currentColor" opacity="0.35" />
          <rect x="4" y="8.4" width="12" height="3.2" rx="1" fill="currentColor" opacity="0.6" />
          <rect x="4" y="12.8" width="12" height="3.2" rx="1" fill="currentColor" />
        </svg>
      </div>
      <div className="text-sm font-semibold text-text-secondary">No tickets here</div>
      <div className="text-xs text-text-subtle mt-0.5">Add one, or drag one in</div>
    </div>
  )
}

function FlagIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" className="text-text-subtle" aria-hidden="true">
      <path d="M4 2v12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M4 2.5h7l-1.7 2.5L11 7.5H4" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  )
}

function TicketRelationIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" className="text-text-subtle" aria-hidden="true">
      <path d="M2.5 5.2a1.2 1.2 0 0 1 1.2-1.2h8.6a1.2 1.2 0 0 1 1.2 1.2v1a1.4 1.4 0 0 0 0 2.6v1a1.2 1.2 0 0 1-1.2 1.2H3.7a1.2 1.2 0 0 1-1.2-1.2v-1a1.4 1.4 0 0 0 0-2.6v-1Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M9.6 4.4v7.2" stroke="currentColor" strokeWidth="1.2" strokeDasharray="1.3 1.3" />
    </svg>
  )
}

function ReleaseIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" className="text-text-subtle" aria-hidden="true">
      <path d="M8 1.8c2.3 1.2 3.6 3.4 3.6 5.9 0 1.2-.3 2.2-.8 3.1H5.2c-.5-.9-.8-1.9-.8-3.1 0-2.5 1.3-4.7 3.6-5.9Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="8" cy="6.4" r="1.1" stroke="currentColor" strokeWidth="1.1" />
      <path d="M5.4 10.6 3.8 12.4l2.1-.3M10.6 10.6l1.6 1.8-2.1-.3M8 12v2.3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function PersonIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" className="text-text-subtle" aria-hidden="true">
      <circle cx="8" cy="5.5" r="2.6" stroke="currentColor" strokeWidth="1.3" />
      <path d="M3 14c0-2.8 2.2-4.5 5-4.5s5 1.7 5 4.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

function formatDate(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function daysBetween(from: number, to: number) {
  return Math.round((to - from) / 86400000)
}

export function KanbanBoardPage() {
  const { projectSlug, storyId, epicId } = useParams()
  const {
    getProjectBySlug,
    getProjectPath,
    stages,
    tickets,
    users,
    timeline,
    moveTicket,
    addStage,
    reorderStages,
    ensureBoardStages,
    currentUser,
    setProjectStatus,
    addProjectMember,
  } = useAppStore()

  const project = projectSlug ? getProjectBySlug(projectSlug) : undefined

  const parentKind: 'story' | 'epic' | null = storyId ? 'story' : epicId ? 'epic' : null
  const parentTicketId = storyId ?? epicId ?? null
  const parentTicket = parentTicketId ? tickets.find((t) => t.id === parentTicketId && t.projectId === project?.id) : undefined

  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  // Merges `patch` into the query string (null removes a key) without piling up history entries.
  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [key, value] of Object.entries(patch)) {
            if (value === null) next.delete(key)
            else next.set(key, value)
          }
          return next
        },
        { replace: true, state: location.state },
      )
    },
    [setSearchParams, location.state],
  )
  // Which ticket's detail view is open lives in the URL (`?ticket=CRM-34`): a ticket link opens
  // it directly, and Back closes it back to this board.
  const [openTicketId, setOpenTicketId] = useOpenTicketParam(tickets, project?.id)

  // Status and created-date filters live in the URL (`?status=pending&created=7d`)
  // so KPI tiles elsewhere can deep-link to a filtered board. Type and release
  // are seeded from it (`?type=all&release=<id>`) and written back on change.
  const statusFilter = parseStatusFilter(searchParams.get('status'))
  const setStatusFilter = (value: StatusFilter) => updateParams({ status: value === 'all' ? null : value })
  const createdParam = searchParams.get('created')
  const dateFilter = useMemo(() => parseDateFilter(createdParam), [createdParam])
  const setDateFilter = (value: DateFilter | null) => updateParams({ created: value ? serializeDateFilter(value) : null })

  const [creatingInStage, setCreatingInStage] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [scopes, setScopesState] = useState<BoardScope[]>(() => scopesFromParam(searchParams.get('type')))
  function setScopes(next: BoardScope[]) {
    setScopesState(next)
    const isDefault = next.length === 1 && next[0] === DEFAULT_SCOPES[0]
    updateParams({ type: isDefault ? null : next.length === 0 ? 'all' : next.join(',') })
  }
  const [assigneeFilter, setAssigneeFilter] = useState<string[]>([])
  const [reportedToMe, setReportedToMe] = useState(false)
  const [createdByMe, setCreatedByMe] = useState(false)
  // "All / Reported to me / Assigned to me / Created by me" is a shortcut over three
  // things: the people filter ("Assigned to me" is exactly "just me" there), a report-to
  // flag and a created-by flag. It is derived, never stored, so it and the people filter
  // can't drift apart.
  const onlyMeAssigned = assigneeFilter.length === 1 && assigneeFilter[0] === currentUser.id
  const relation: TicketRelation = reportedToMe ? 'reported' : createdByMe ? 'created' : onlyMeAssigned ? 'assigned' : 'all'
  // Switching whose tickets are shown clears the Type filter so nothing stays hidden.
  function changeAssigneeFilter(ids: string[]) {
    setAssigneeFilter(ids)
    // Picking just yourself here *is* "Assigned to me", which is neither of the other two.
    if (ids.length === 1 && ids[0] === currentUser.id) {
      setReportedToMe(false)
      setCreatedByMe(false)
    }
    setScopes([])
  }
  function changeRelation(next: TicketRelation) {
    setReportedToMe(next === 'reported')
    setCreatedByMe(next === 'created')
    if (next === 'assigned') setAssigneeFilter([currentUser.id])
    // Leaving "Assigned to me" un-ticks your name; anyone else you'd picked stays picked.
    else if (onlyMeAssigned) setAssigneeFilter([])
    setScopes([])
  }
  const [priorityFilter, setPriorityFilter] = useState<Priority[]>([])
  const [releaseFilter, setReleaseFilterState] = useState<string>(() => searchParams.get('release') ?? '')
  function setReleaseFilter(id: string) {
    setReleaseFilterState(id)
    updateParams({ release: id || null })
  }
  const [search, setSearch] = useState('')
  const [activeDragId, setActiveDragId] = useState<string | null>(null)
  const [addingStage, setAddingStage] = useState(false)
  const [newStageName, setNewStageName] = useState('')
  const [insertPosition, setInsertPosition] = useState('end')
  const [addingStageAtEnd, setAddingStageAtEnd] = useState(false)
  const [endStageName, setEndStageName] = useState('')
  const [confirmAction, setConfirmAction] = useState<{
    title: string
    message?: string
    danger?: boolean
    onConfirm: () => void
  } | null>(null)
  const [view, setView] = useState<'board' | 'list' | 'reports'>('board')
  const addStagePopoverRef = useRef<HTMLDivElement>(null)

  // The Add stage popover is anchored to a button that can sit near the right
  // edge, so nudge it left by however much would otherwise be clipped.
  useLayoutEffect(() => {
    const el = addStagePopoverRef.current
    if (!addingStage || !el) return
    el.style.transform = ''
    const margin = 12
    const overflow = el.getBoundingClientRect().right - (window.innerWidth - margin)
    if (overflow > 0) {
      const left = el.getBoundingClientRect().left
      el.style.transform = `translateX(-${Math.min(overflow, Math.max(left - margin, 0))}px)`
    }
  }, [addingStage])

  // Navigating between boards (e.g. via a ticket's "Go to board" button) reuses
  // this same component instance, so its local state — an in-progress "add
  // ticket" form — has to be reset by hand on each move. (The open flyout is
  // driven by the URL, which a board-to-board navigation replaces.)
  // The first run is skipped so filters seeded from the URL survive mount.
  const boardKey = `${projectSlug}|${storyId ?? ''}|${epicId ?? ''}`
  const lastBoardKey = useRef(boardKey)
  useEffect(() => {
    if (lastBoardKey.current === boardKey) return
    lastBoardKey.current = boardKey
    setCreatingInStage(null)
    setAddingStage(false)
    setAddingStageAtEnd(false)
    setReleaseFilterState('')
  }, [boardKey])

  // Jumping to a different project always lands on the Kanban board — a
  // list/reports view chosen on the previous project shouldn't carry over.
  useEffect(() => {
    setView('board')
  }, [projectSlug])

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const collisionDetection: CollisionDetection = (args) => {
    const isColumnDrag = String(args.active.id).startsWith('col-')
    const filtered = args.droppableContainers.filter((c) => String(c.id).startsWith('col-') === isColumnDrag)
    return closestCenter({ ...args, droppableContainers: filtered })
  }

  // A story's own board (tasks/bugs) is independent and auto-seeded on first
  // visit. An epic's own board reuses the project's stages (its cards are
  // stories, which already live on the project board) so a story never has
  // two disconnected positions.
  const boardOwnerTicketId = parentKind === 'story' ? parentTicketId : null

  // A story's board is created on first visit, so until that fetch settles its
  // stage list can be empty — show skeleton columns rather than a blank board.
  const [settledBoardId, setSettledBoardId] = useState<string | null>(null)
  useEffect(() => {
    if (project && parentKind === 'story' && parentTicketId) {
      let cancelled = false
      ensureBoardStages(project.id, parentTicketId)
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setSettledBoardId(parentTicketId)
        })
      return () => {
        cancelled = true
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id, parentKind, parentTicketId])

  const boardStages = useMemo(
    () =>
      stages
        .filter((s) => s.projectId === project?.id && s.ownerTicketId === boardOwnerTicketId)
        .sort((a, b) => a.order - b.order),
    [stages, project, boardOwnerTicketId],
  )

  const projectMembers = users
    .filter((u) => project?.memberIds.includes(u.id))
    .sort((a, b) => a.name.localeCompare(b.name))

  // Which ticket type populates the board's cards right now.
  // At the project level the Type filter is a multi-select; nothing checked
  // means no filter, i.e. every type.
  const cardTypes: IssueType[] =
    parentKind === 'story'
      ? ['task', 'bug']
      : parentKind === 'epic'
        ? ['story']
        : scopes.length > 0
          ? scopes
          : allScopes

  // Every release ticket in the project, independent of the Type filter —
  // backs the Release filter dropdown, latest due date first.
  const allReleases = useMemo(
    () =>
      tickets
        .filter((t) => t.projectId === project?.id && t.type === 'release')
        .sort((a, b) => (b.dueDate ?? '').localeCompare(a.dueDate ?? '')),
    [tickets, project],
  )

  // Tasks/bugs don't live on the project's own stages — each sits on its
  // parent story's own independent board. The aggregate Tasks/Bugs view at
  // the project level has no single board to place them on, so it's a
  // read-only rollup that buckets each ticket by matching its own current
  // stage's NAME against the project's stage names (ids differ per story).
  // Tasks/bugs sit on their own story's board, so at the project level they're
  // bucketed by stage name; stories/epics still use the project's real stages.
  const isAggregateTicket = (t: Ticket) => !parentKind && (t.type === 'task' || t.type === 'bug')
  const isAggregateTaskScope = !parentKind && cardTypes.some((ty) => ty === 'task' || ty === 'bug')
  const isAggregateOnly = isAggregateTaskScope && cardTypes.every((ty) => ty === 'task' || ty === 'bug')

  // Every board's last stage in this project: what "Done" means for any ticket.
  const finalStageIds = useMemo(
    () => buildFinalStageIds(stages.filter((s) => s.projectId === project?.id)),
    [stages, project?.id],
  )

  const boardCards = useMemo(() => {
    // Typing a ticket's key finds it even when the Type filter (Stories, by
    // default) would otherwise hide it.
    const keyQuery = !parentKind && isTicketKeyQuery(search) ? search : null
    return tickets.filter((t) => {
      if (t.projectId !== project?.id) return false
      if (!cardTypes.includes(t.type) && !(keyQuery && t.type !== 'release' && keyMatches(t.key, keyQuery))) return false
      if (parentKind === 'story') {
        if (t.storyId !== parentTicketId) return false
      } else if (parentKind === 'epic') {
        if (t.epicId !== parentTicketId) return false
      }
      if (assigneeFilter.length > 0 && !t.assignedToIds.some((id) => assigneeFilter.includes(id))) return false
      if (reportedToMe && t.reportToId !== currentUser.id) return false
      if (createdByMe && t.reporterId !== currentUser.id) return false
      if (priorityFilter.length > 0 && !priorityFilter.includes(t.priority)) return false
      if (releaseFilter && releaseIdForTicket(t, tickets) !== releaseFilter) return false
      // "Done" = in the last stage of the ticket's own board (a task's is its story's).
      if (statusFilter !== 'all' && finalStageIds.has(t.stageId) !== (statusFilter === 'done')) return false
      if (dateFilter && !matchesDateFilter(t.createdAt, dateFilter)) return false
      if (!matchesTicketSearch(t, search)) return false
      return true
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    tickets,
    project,
    parentKind,
    parentTicketId,
    cardTypes.join(','),
    assigneeFilter,
    reportedToMe,
    createdByMe,
    currentUser.id,
    priorityFilter,
    releaseFilter,
    statusFilter,
    finalStageIds,
    dateFilter,
    search,
  ])

  // Story cards (whether shown at the top level or inside an epic's board)
  // get a progress bar from their own independent task/bug board; epic cards
  // get one from the stories under them, which already live on these same
  // project stages.
  const storyCardIds = useMemo(
    () => (boardCards.some((c) => c.type === 'story') ? boardCards.filter((c) => c.type === 'story').map((c) => c.id) : []),
    [boardCards],
  )
  useEffect(() => {
    if (!project) return
    storyCardIds.forEach((id) => ensureBoardStages(project.id, id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id, storyCardIds.join(',')])

  // For the aggregate Tasks/Bugs rollup, every referenced story's own board
  // has to be loaded so each task's real current stage name can be resolved.
  const taskOwnerStoryIds = useMemo(() => {
    if (!isAggregateTaskScope) return []
    const ids = new Set<string>()
    tickets.forEach((t) => {
      if (t.projectId === project?.id && (t.type === 'task' || t.type === 'bug') && t.storyId) ids.add(t.storyId)
    })
    return Array.from(ids)
  }, [tickets, project, isAggregateTaskScope])
  useEffect(() => {
    if (!project) return
    taskOwnerStoryIds.forEach((id) => ensureBoardStages(project.id, id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id, taskOwnerStoryIds.join(',')])

  function resolveStageName(ticket: Ticket): string | undefined {
    return stages.find((s) => s.id === ticket.stageId)?.name
  }

  function progressForCard(card: Ticket): { done: number; total: number } | null {
    if (!project) return null
    if (card.type === 'story') {
      const children = tickets.filter((t) => t.storyId === card.id && (t.type === 'task' || t.type === 'bug'))
      if (children.length === 0) return null
      const ownStages = stages
        .filter((s) => s.projectId === project.id && s.ownerTicketId === card.id)
        .sort((a, b) => a.order - b.order)
      const lastId = ownStages[ownStages.length - 1]?.id
      return { done: lastId ? children.filter((c) => c.stageId === lastId).length : 0, total: children.length }
    }
    if (card.type === 'epic') {
      const children = tickets.filter((t) => t.epicId === card.id && t.type === 'story')
      if (children.length === 0) return null
      const lastId = boardStages[boardStages.length - 1]?.id
      return { done: lastId ? children.filter((c) => c.stageId === lastId).length : 0, total: children.length }
    }
    return null
  }

  // Time-till-next-release bar: only meaningful at the project's own board.
  const nextRelease = useMemo(() => {
    if (!project || parentKind) return null
    const now = Date.now()
    const upcoming = tickets
      .filter((t) => t.projectId === project.id && t.type === 'release' && t.dueDate)
      .filter((t) => new Date(t.dueDate!).getTime() >= now)
      .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
    return upcoming[0] ?? null
  }, [tickets, project, parentKind])

  if (!project) {
    return (
      <div className="h-full grid place-items-center">
        <div className="text-center">
          <p className="text-text-secondary mb-3">Project not found or you don't have access.</p>
          <Link to="/" className="text-brand font-medium text-sm">
            Back to projects
          </Link>
        </div>
      </div>
    )
  }

  if (parentKind && !parentTicket) {
    return (
      <div className="h-full grid place-items-center">
        <div className="text-center">
          <p className="text-text-secondary mb-3">That {parentKind}'s board isn't available.</p>
          <Link to={getProjectPath(project.id, '/board')} className="text-brand font-medium text-sm">
            Back to the project board
          </Link>
        </div>
      </div>
    )
  }

  const currentProjectId = project.id
  const isArchived = project.status === 'archived'
  // Adding a stage is only offered on the project's own top-level board —
  // never inside a story's/epic's own drill-down board.
  const canAddStage = !isArchived && !parentKind
  const activeTicket = activeDragId ? tickets.find((t) => t.id === activeDragId) : null
  const activeColumnStage = activeDragId?.startsWith('col-')
    ? boardStages.find((s) => s.id === stageIdFromColumnDragId(activeDragId))
    : null

  // Only a story's or epic's own drill-down board pins the ticket type and
  // parent — the project's own board always offers every type, regardless of
  // which scope you're currently viewing.
  const restrictTypes: IssueType[] | undefined = parentKind === 'story' ? ['task', 'bug'] : parentKind === 'epic' ? ['story'] : undefined
  const forcedStoryId = parentKind === 'story' ? parentTicketId ?? undefined : undefined
  const forcedEpicId = parentKind === 'epic' ? parentTicketId ?? undefined : undefined

  function handleDragStart(e: DragStartEvent) {
    setActiveDragId(String(e.active.id))
  }

  function handleDragEnd(e: DragEndEvent) {
    setActiveDragId(null)
    const { active, over } = e
    if (!over) return
    const activeId = String(active.id)
    const overId = String(over.id)

    if (activeId.startsWith('col-')) {
      if (!overId.startsWith('col-') || activeId === overId) return
      const activeStageId = stageIdFromColumnDragId(activeId)
      const overStageId = stageIdFromColumnDragId(overId)
      const ids = boardStages.map((s) => s.id)
      const oldIndex = ids.indexOf(activeStageId)
      const newIndex = ids.indexOf(overStageId)
      if (oldIndex === -1 || newIndex === -1) return
      reorderStages(currentProjectId, arrayMove(ids, oldIndex, newIndex), boardOwnerTicketId)
      return
    }

    // The Tasks/Bugs rollup buckets by stage NAME, not by a real shared stage
    // id — each task's actual stage lives on its own story's board. Dropping
    // it on a column here has to resolve to that story's own same-named
    // stage, so the move shows up consistently everywhere (this rollup, the
    // story's own board, list view, everywhere).
    const draggedTicket = tickets.find((t) => t.id === activeId)
    if (draggedTicket && isAggregateTicket(draggedTicket)) {
      const targetColumn = boardStages.find((s) => s.id === overId)
      const ticket = draggedTicket
      if (!targetColumn) return
      // A task/bug with no parent story isn't on any story's board — it moves
      // through the project's own stages (same as the ticket flyout's Stage
      // field), so the column it's dropped on is the target as-is.
      if (!ticket.storyId) {
        moveTicket(activeId, targetColumn.id)
        return
      }
      const targetStage = stages.find(
        (s) => s.projectId === currentProjectId && s.ownerTicketId === ticket.storyId && s.name === targetColumn.name,
      )
      if (!targetStage) return
      moveTicket(activeId, targetStage.id)
      return
    }

    moveTicket(activeId, overId)
  }

  function submitNewStage() {
    if (!newStageName.trim()) return
    const insertIndex = insertPosition === 'end' ? undefined : boardStages.findIndex((s) => s.id === insertPosition)
    addStage(currentProjectId, newStageName.trim(), insertIndex === -1 ? undefined : insertIndex, boardOwnerTicketId)
    setNewStageName('')
    setInsertPosition('end')
    setAddingStage(false)
  }

  function submitEndStage() {
    if (!endStageName.trim()) return
    addStage(currentProjectId, endStageName.trim(), undefined, boardOwnerTicketId)
    setEndStageName('')
    setAddingStageAtEnd(false)
  }

  return (
    <div className="h-full flex flex-col">
      <div className="shrink-0 border-b border-border-subtle bg-canvas-surface">
        <div className="px-4 pt-4 sm:px-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between mb-4">
          {parentTicket ? (
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span title={`Issue type: ${parentTicket.type}`}>
                  <IssueTypeBadge type={parentTicket.type} />
                </span>
                <h1 className="text-lg font-bold text-text-primary truncate">{parentTicket.title}</h1>
                {isArchived && (
                  <span className="text-[10px] font-bold uppercase tracking-wide text-status-done-text bg-status-done-bg rounded-full px-2.5 py-1">
                    Archived
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="min-w-0 flex items-start gap-3">
              <div className="h-14 w-14 rounded-lg bg-brand/10 text-brand grid place-items-center shrink-0 font-bold text-lg">
                {project.key.slice(0, 2)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Link
                    to={getProjectPath(project.id)}
                    title="Open project details"
                    className="group -mx-1.5 flex min-w-0 max-w-xl items-center gap-1.5 rounded-md px-1.5 py-0.5 text-text-primary transition-colors hover:bg-brand/5 hover:text-brand focus-visible:outline-2 focus-visible:outline-focus-ring"
                  >
                    <h1 className="truncate text-xl font-bold leading-tight underline decoration-transparent decoration-2 underline-offset-4 transition-colors group-hover:decoration-brand/50">
                      {project.name}
                    </h1>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                      className="shrink-0 text-text-subtle transition-all duration-150 group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-brand"
                    >
                      <path d="M5 11l6-6M6 5h5v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </Link>
                  <span className="rounded bg-brand/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-brand">
                    {project.key}
                  </span>
                  {isArchived ? (
                    <span className="rounded bg-status-done-bg px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-status-done-text">
                      Archived
                    </span>
                  ) : (
                    <span className="rounded bg-highlight/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-highlight">
                      Active
                    </span>
                  )}
                </div>
                {project.purpose && (
                  <p className="text-sm text-text-secondary mt-1.5 max-w-2xl truncate" title={project.purpose}>
                    {project.purpose}
                  </p>
                )}
                <div className="flex items-center gap-x-2 gap-y-1 flex-wrap mt-2 text-xs text-text-secondary">
                  <AvatarStack userList={projectMembers} size={20} />
                  <Link to={getProjectPath(project.id, '/members')} className="hover:text-brand hover:underline" title="See everyone on this project">
                    {project.memberIds.length} member{project.memberIds.length === 1 ? '' : 's'}
                  </Link>
                </div>
              </div>
            </div>
          )}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {parentTicket && (
              <Link
                to={getProjectPath(project.id, '/board')}
                className="flex items-center gap-1.5 text-sm font-medium text-text-secondary border border-border-subtle hover:border-brand hover:text-brand rounded-full px-4 py-2"
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path d="M13 8H3M7 4L3 8l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Go to main board
              </Link>
            )}
            {!parentKind && (
              <button
                onClick={() => {
                  if (isArchived) {
                    setProjectStatus(project.id, 'active')
                  } else {
                    setConfirmAction({
                      title: `Archive ${project.name}?`,
                      message: 'It will move out of the active sidebar list.',
                      danger: true,
                      onConfirm: () => {
                        setProjectStatus(project.id, 'archived')
                        setConfirmAction(null)
                      },
                    })
                  }
                }}
                className={`flex items-center gap-1.5 text-sm font-medium border rounded-full px-4 py-2 ${
                  isArchived
                    ? 'text-text-secondary border-border-subtle hover:border-brand hover:text-brand'
                    : 'text-destructive-text border-border-subtle hover:border-destructive-text'
                }`}
              >
                {isArchived ? <IconReopen /> : <IconArchive />}
                {isArchived ? 'Reopen project' : 'Archive'}
              </button>
            )}
            {!isArchived && (
              <button
                onClick={() => setImporting(true)}
                title="Create tickets in bulk from a CSV or Excel file"
                className="flex items-center gap-1.5 text-sm font-medium text-brand border border-brand/40 hover:bg-brand/5 rounded-full px-4 py-2"
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path d="M8 10V2M5 5l3-3 3 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M2.5 10v2.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
                Import
              </button>
            )}
            {!isArchived && (
              <button
                onClick={() => setCreatingInStage(boardStages[0]?.id ?? '')}
                className="flex items-center gap-1.5 bg-brand hover:bg-brand-hover text-on-brand text-sm font-medium rounded-full px-4 py-2"
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                Create ticket
              </button>
            )}
          </div>
        </div>
        {isArchived && (
          <div className="mb-3 text-xs text-status-done-text bg-status-done-bg rounded px-3 py-2">
            This project is archived and read-only. Reopen it to make changes.
          </div>
        )}
        </div>
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3 sm:px-5">
          <div className="relative min-w-[10rem] max-w-[14rem] flex-1">
            <svg
              width="13"
              height="13"
              viewBox="0 0 16 16"
              fill="none"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle pointer-events-none"
            >
              <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.4" />
              <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search this board…"
              className={`h-8 w-full text-sm border rounded-full pl-8 pr-3 focus:bg-canvas-surface focus:border-focus-ring focus:outline-none ${
                search.trim()
                  ? 'border-brand bg-brand/5 text-brand font-medium'
                  : 'border-border-subtle bg-canvas-surface'
              }`}
            />
          </div>
          {statusFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              title="Show every ticket again"
              className="h-8 shrink-0 flex items-center gap-1.5 text-sm font-medium rounded-full pl-3.5 pr-2.5 border border-brand bg-brand/5 text-brand hover:bg-brand/10 transition-colors"
            >
              {statusFilter === 'pending' ? 'Pending tickets' : 'Done tickets'}
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
          )}
          {!parentKind && (
            <MultiFilterDropdown
              label="Type"
              allLabel="All types"
              values={scopes}
              onChange={setScopes}
              options={scopeOptions}
              renderIcon={(v) => <IssueTypeIcon type={v} size={13} />}
              compact
            />
          )}
          {!parentKind && (
            <FilterDropdown
              label="Release"
              value={releaseFilter}
              onChange={setReleaseFilter}
              icon={<ReleaseIcon />}
              compact
              options={[
                { value: '', label: 'All releases' },
                ...allReleases.map((r) => ({ value: r.id, label: r.id === nextRelease?.id ? `${r.title} (Next)` : r.title })),
              ]}
            />
          )}
          <FilterDropdown
            label="Tickets"
            value={relation}
            onChange={changeRelation}
            options={relationOptions}
            icon={<TicketRelationIcon />}
            compact
          />
          <MultiFilterDropdown
            label="Assignee"
            allLabel="Everyone"
            values={assigneeFilter}
            onChange={changeAssigneeFilter}
            icon={<PersonIcon />}
            compact
            options={[
              { value: currentUser.id, label: `${currentUser.name} (me)` },
              ...projectMembers
                .filter((m) => m.id !== currentUser.id)
                .map((m) => ({ value: m.id, label: m.name })),
            ]}
          />
          <MultiFilterDropdown
            label="Priority"
            allLabel="All priorities"
            values={priorityFilter}
            onChange={setPriorityFilter}
            options={[
              { value: 'High', label: 'High' },
              { value: 'Medium', label: 'Medium' },
              { value: 'Low', label: 'Low' },
            ]}
            icon={<FlagIcon />}
            renderIcon={(v) => <PriorityIcon priority={v} />}
            compact
          />
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} compact />
          {!parentKind && (
            <ProjectPeoplePanel
              members={projectMembers}
              allUsers={users}
              onAddMember={(userId) => addProjectMember(project.id, userId)}
            />
          )}
          {canAddStage && (
            <div className="relative">
              <button
                onClick={() => setAddingStage((v) => !v)}
                className={`h-8 flex items-center gap-1.5 text-sm border rounded-full px-3.5 transition-colors ${
                  addingStage
                    ? 'text-brand border-brand bg-brand/5'
                    : 'text-text-secondary hover:text-brand border-dashed border-border-bold hover:border-brand'
                }`}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                Add stage
              </button>
              {addingStage && (
                <div
                  ref={addStagePopoverRef}
                  className="absolute left-0 top-full mt-3 z-40 flex flex-wrap items-center gap-1.5 bg-canvas-surface border border-focus-ring rounded-md flyout-shadow p-1.5 w-max max-w-[calc(100vw-1.5rem)]"
                >
                  <input
                    autoFocus
                    value={newStageName}
                    onChange={(e) => setNewStageName(e.target.value)}
                    placeholder="Stage name"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') submitNewStage()
                      if (e.key === 'Escape') setAddingStage(false)
                    }}
                    className="h-8 text-sm rounded-full px-3 w-36 focus:outline-none"
                  />
                  <FilterDropdown
                    label="Position"
                    value={insertPosition}
                    onChange={setInsertPosition}
                    options={[
                      { value: 'end', label: 'At the end' },
                      ...boardStages.map((s) => ({ value: s.id, label: `Before "${s.name}"` })),
                    ]}
                  />
                  <button
                    onClick={submitNewStage}
                    className="text-xs font-medium bg-brand text-on-brand rounded-full px-3 h-8"
                  >
                    Add
                  </button>
                  <button
                    onClick={() => setAddingStage(false)}
                    className="text-xs font-medium text-text-secondary px-2 h-8"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
          <div className="ml-auto flex h-8 shrink-0 items-center gap-0.5 rounded-xl border border-border-subtle bg-canvas-surface p-0.5">
            <button
              onClick={() => setView('board')}
              title="Board view"
              className={`h-full w-9 grid place-items-center rounded-lg transition-colors ${
                view === 'board' ? 'bg-brand text-on-brand shadow-sm' : 'text-text-secondary hover:bg-canvas-sunken'
              }`}
            >
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                <rect x="1.5" y="2.5" width="4" height="11" rx="0.8" stroke="currentColor" strokeWidth="1.3" />
                <rect x="6.5" y="2.5" width="4" height="7" rx="0.8" stroke="currentColor" strokeWidth="1.3" />
                <rect x="11.5" y="2.5" width="3" height="11" rx="0.8" stroke="currentColor" strokeWidth="1.3" />
              </svg>
            </button>
            <button
              onClick={() => setView('list')}
              title="List view"
              className={`h-full w-9 grid place-items-center rounded-lg transition-colors ${
                view === 'list' ? 'bg-brand text-on-brand shadow-sm' : 'text-text-secondary hover:bg-canvas-sunken'
              }`}
            >
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                <circle cx="2.3" cy="3.5" r="1" fill="currentColor" />
                <circle cx="2.3" cy="8" r="1" fill="currentColor" />
                <circle cx="2.3" cy="12.5" r="1" fill="currentColor" />
                <path d="M5.5 3.5h9M5.5 8h9M5.5 12.5h9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
            </button>
            {!parentKind && (
              <button
                onClick={() => setView('reports')}
                title="Reports view"
                className={`h-full w-9 grid place-items-center rounded-lg transition-colors ${
                  view === 'reports' ? 'bg-brand text-on-brand shadow-sm' : 'text-text-secondary hover:bg-canvas-sunken'
                }`}
              >
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                  <path d="M3 15V9M8 15V5M13 15v-3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>

      {(() => {
        // Selecting "All releases" or the upcoming one itself shows the usual
        // "next release" countdown; picking any other release from the
        // dropdown swaps it for that release's own timeline, in red, so it
        // reads as "not the one currently being counted down to."
        const isNextDisplay = !releaseFilter || releaseFilter === nextRelease?.id
        const displayRelease = isNextDisplay ? nextRelease : allReleases.find((r) => r.id === releaseFilter) ?? null
        if (!displayRelease || !displayRelease.dueDate) return null

        const start = displayRelease.startDate ? new Date(displayRelease.startDate).getTime() : Date.now()
        const due = new Date(displayRelease.dueDate).getTime()
        const now = Date.now()
        const pct = due > start ? Math.min(100, Math.max(0, Math.round(((now - start) / (due - start)) * 100))) : 100
        const daysLeft = daysBetween(now, due)
        const overdue = daysLeft < 0
        const barColor = isNextDisplay ? 'bg-brand' : 'bg-priority-high'

        return (
          <div className="px-4 pt-3 sm:px-5 shrink-0">
            <div className="bg-canvas-base rounded-md px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-1 text-xs">
                <span className="flex items-center gap-2">
                  <span className="font-semibold text-text-primary">
                    {isNextDisplay ? 'Next release' : 'Release'}: {displayRelease.title}
                  </span>
                  <PriorityBadge priority={displayRelease.priority} />
                </span>
                <span className={overdue ? 'text-destructive-text font-medium' : 'text-text-secondary'}>
                  {overdue
                    ? `${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? '' : 's'} overdue`
                    : daysLeft === 0
                      ? 'Due today'
                      : `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`}{' '}
                  · {formatDate(displayRelease.dueDate)}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-canvas-sunken overflow-hidden">
                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          </div>
        )
      })()}

      {parentKind === 'story' && boardStages.length === 0 && settledBoardId !== parentTicketId ? (
        <BoardColumnsSkeleton standalone />
      ) : view === 'board' ? (
        <DndContext sensors={sensors} collisionDetection={collisionDetection} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
          <div className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden px-4 py-4 sm:px-5">
            <SortableContext items={boardStages.map((s) => columnDragId(s.id))} strategy={horizontalListSortingStrategy}>
              <div className="flex gap-3 h-full">
                {boardStages.map((stage) => {
                  // The aggregate Tasks/Bugs rollup has no real stage ids of its
                  // own to match against (each task's id belongs to its own
                  // story's board) — bucket by stage NAME instead.
                  const stageTickets = boardCards
                    .filter((t) => (isAggregateTicket(t) ? resolveStageName(t) === stage.name : t.stageId === stage.id))
                    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
                  return (
                    <StageColumn key={stage.id} stage={stage} count={stageTickets.length} canManage={!isArchived && !isAggregateOnly}>
                      {stageTickets.map((t) => (
                        <TicketCard key={t.id} ticket={t} onOpen={setOpenTicketId} progress={progressForCard(t)} />
                      ))}
                      {!isArchived && !isAggregateOnly && (
                        <button
                          onClick={() => setCreatingInStage(stage.id)}
                          className="w-full text-left text-sm text-text-subtle hover:text-brand hover:bg-canvas-surface rounded-full px-3 py-1.5 flex items-center gap-1.5 transition-colors"
                        >
                          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                            <path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                          </svg>
                          Add ticket
                        </button>
                      )}
                      {stageTickets.length === 0 && <EmptyStagePlaceholder />}
                    </StageColumn>
                  )
                })}
                {canAddStage && (
                  <div className="flex flex-col w-[340px] shrink-0 h-full pt-2">
                    {addingStageAtEnd ? (
                      <div className="bg-canvas-surface border border-focus-ring rounded-md p-2 flex flex-col gap-1.5">
                        <input
                          autoFocus
                          value={endStageName}
                          onChange={(e) => setEndStageName(e.target.value)}
                          placeholder="Stage name"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') submitEndStage()
                            if (e.key === 'Escape') setAddingStageAtEnd(false)
                          }}
                          className="h-8 text-sm border border-border-subtle rounded px-2 focus:border-focus-ring focus:outline-none"
                        />
                        <div className="flex gap-1.5">
                          <button
                            onClick={submitEndStage}
                            className="text-xs font-medium bg-brand text-on-brand rounded-full px-3 h-7"
                          >
                            Add stage
                          </button>
                          <button
                            onClick={() => setAddingStageAtEnd(false)}
                            className="text-xs font-medium text-text-secondary px-2 h-7"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => setAddingStageAtEnd(true)}
                        className="h-10 flex items-center justify-center gap-1.5 text-sm text-text-secondary hover:text-brand border-2 border-dashed border-border-bold hover:border-brand rounded-full transition-colors"
                      >
                        <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                          <path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                        </svg>
                        Add stage
                      </button>
                    )}
                  </div>
                )}
                <div className="w-4 shrink-0" aria-hidden="true" />
              </div>
            </SortableContext>
          </div>
          <ZoomSafeDragOverlay itemId={activeDragId}>
            {activeTicket ? (
              <TicketCardOverlay ticket={activeTicket} progress={progressForCard(activeTicket)} />
            ) : activeColumnStage ? (
              <div className="w-[340px] rounded-md border-2 border-focus-ring bg-canvas-sunken/90 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-text-secondary shadow-lg">
                {activeColumnStage.name}
              </div>
            ) : null}
          </ZoomSafeDragOverlay>
        </DndContext>
      ) : view === 'list' ? (
        <TicketListView
          tickets={boardCards}
          stages={isAggregateTaskScope ? stages.filter((s) => s.projectId === project.id) : boardStages}
          onOpen={setOpenTicketId}
        />
      ) : (
        <ProjectReportsView
          tickets={tickets.filter((t) => t.projectId === currentProjectId)}
          stages={boardStages}
          members={projectMembers}
          timeline={timeline}
          onOpenTicket={setOpenTicketId}
        />
      )}

      {openTicketId && <TicketDetailFlyout ticketId={openTicketId} onClose={() => setOpenTicketId(null)} backLabel="Back to board" />}
      {creatingInStage !== null && (
        <NewTicketModal
          projectId={project.id}
          defaultStageId={creatingInStage || boardStages[0]?.id}
          stageOptions={parentKind ? boardStages : undefined}
          restrictTypes={restrictTypes}
          forcedStoryId={forcedStoryId}
          forcedEpicId={forcedEpicId}
          onClose={() => setCreatingInStage(null)}
        />
      )}
      {importing && (
        <ImportTicketsModal
          projectId={project.id}
          defaultStoryId={forcedStoryId}
          defaultEpicId={forcedEpicId}
          onClose={() => setImporting(false)}
        />
      )}
      {confirmAction && (
        <ConfirmDialog
          title={confirmAction.title}
          message={confirmAction.message}
          danger={confirmAction.danger}
          confirmLabel="Archive"
          onConfirm={confirmAction.onConfirm}
          onCancel={() => setConfirmAction(null)}
        />
      )}
    </div>
  )
}
