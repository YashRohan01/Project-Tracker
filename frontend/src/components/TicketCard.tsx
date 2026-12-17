import { useDraggable } from '@dnd-kit/core'
import type { Ticket, User } from '../types'
import { useAppStore } from '../store/AppStore'
import { Avatar, AvatarStack } from './Avatar'
import { IssueTypeBadge, priorityColor } from './Badges'

function formatDate(iso: string | null) {
  if (!iso) return null
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

type Progress = { done: number; total: number } | null | undefined

function CardBody({
  ticket,
  assignees,
  dueDate,
  progress,
  commentCount,
  projectName,
}: {
  ticket: Ticket
  projectName?: string
  assignees: User[]
  dueDate: string | null
  progress: Progress
  commentCount: number
}) {
  return (
    <>
      <div className="flex items-center justify-between mb-1.5">
        <span
          className="text-[10px] font-mono font-semibold text-text-subtle flex items-center gap-1"
          title={`Ticket key: ${ticket.key}`}
        >
          {ticket.key}
        </span>
        <span title={`Issue type: ${ticket.type}`}>
          <IssueTypeBadge type={ticket.type} />
        </span>
      </div>

      {projectName && (
        <div className="text-[10px] font-semibold uppercase tracking-wide text-brand truncate mb-0.5" title={`Project: ${projectName}`}>
          {projectName}
        </div>
      )}
      <div className="text-sm font-bold text-text-primary line-clamp-2 mb-2 leading-snug">{ticket.title}</div>

      {ticket.epicId && (
        <div className="mb-1.5">
          <EpicRow epicId={ticket.epicId} projectId={ticket.projectId} />
        </div>
      )}

      {assignees.length > 0 && (
        <div className="flex items-center gap-1.5 mb-2 min-w-0" title={`Assigned to: ${assignees.map((a) => a.name).join(', ')}`}>
          <PersonIcon />
          <span className="text-[11px] text-text-secondary truncate">{assignees.map((a) => a.name).join(', ')}</span>
        </div>
      )}

      <div className="flex items-center justify-between pt-1.5 border-t border-border-subtle">
        <div className="flex items-center gap-2.5">
          {ticket.storyPoints != null && (
            <span
              className="flex items-center gap-1 text-[11px] font-semibold text-heading"
              title="Story points"
            >
              <PointsIcon />
              {ticket.storyPoints}
            </span>
          )}
          {commentCount > 0 && (
            <span
              className="flex items-center gap-1 text-[11px] text-text-subtle"
              title={`${commentCount} comment${commentCount === 1 ? '' : 's'}`}
            >
              <CommentIcon />
              {commentCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {dueDate && (
            <span className="flex items-center gap-1 text-[10px] text-text-subtle" title={`Due date: ${dueDate}`}>
              <CalendarIcon />
              {dueDate}
            </span>
          )}
          <span title={assignees.length > 0 ? `Assigned to: ${assignees.map((a) => a.name).join(', ')}` : 'Unassigned'}>
            {assignees.length > 0 ? <AvatarStack userList={assignees} size={22} /> : <Avatar size={22} />}
          </span>
        </div>
      </div>

      {progress && progress.total > 0 && (
        <div className="mt-2 pt-2 border-t border-border-subtle">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] text-text-subtle">
              {progress.done}/{progress.total} done
            </span>
            <span className="text-[10px] font-semibold text-text-secondary">
              {Math.round((progress.done / progress.total) * 100)}%
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-canvas-sunken overflow-hidden">
            <div
              className="h-full rounded-full bg-brand"
              style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
            />
          </div>
        </div>
      )}
    </>
  )
}

export function TicketCard({
  ticket,
  onOpen,
  progress,
  projectName,
}: {
  ticket: Ticket
  /** Shown above the title when tickets from several projects share one board. */
  projectName?: string
  onOpen: (id: string) => void
  /** Rendered as a thin bar under the card — e.g. done-tasks/total for a story, done-stories/total for an epic. */
  progress?: Progress
}) {
  const { users, comments } = useAppStore()
  const assignees = users.filter((u) => ticket.assignedToIds.includes(u.id))
  const dueDate = formatDate(ticket.dueDate)
  const commentCount = comments.filter((c) => c.ticketId === ticket.id).length

  // No `transform` is applied here: a <DragOverlay> (see TicketCardOverlay
  // below) renders the floating "lifted" copy that follows the pointer, so
  // this source card only needs to dim in place, not also translate itself —
  // doing both produced two overlapping, independently-moving copies.
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: ticket.id,
  })

  const style = {
    opacity: isDragging ? 0.4 : 1,
    borderLeftWidth: '4px',
    borderLeftColor: priorityColor[ticket.priority],
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={() => onOpen(ticket.id)}
      title={`Priority: ${ticket.priority}`}
      className="bg-canvas-surface border border-border-subtle card-shadow hover:card-shadow-hover rounded px-3 py-2.5 mb-2 transition-[box-shadow,opacity] duration-150 cursor-grab active:cursor-grabbing"
    >
      <CardBody
        ticket={ticket}
        projectName={projectName}
        assignees={assignees}
        dueDate={dueDate}
        progress={progress}
        commentCount={commentCount}
      />
    </div>
  )
}

/** The floating preview dnd-kit renders inside <DragOverlay> while a card is being dragged — a static, non-interactive copy, not a second draggable instance of the same ticket. */
export function TicketCardOverlay({ ticket, progress, projectName }: { ticket: Ticket; progress?: Progress; projectName?: string }) {
  const { users, comments } = useAppStore()
  const assignees = users.filter((u) => ticket.assignedToIds.includes(u.id))
  const dueDate = formatDate(ticket.dueDate)
  const commentCount = comments.filter((c) => c.ticketId === ticket.id).length

  const style = {
    borderLeftWidth: '4px',
    borderLeftColor: priorityColor[ticket.priority],
  }

  return (
    <div
      style={style}
      className="drag-lift bg-canvas-surface border border-focus-ring rounded px-3 py-2.5 cursor-grabbing"
    >
      <CardBody
        ticket={ticket}
        projectName={projectName}
        assignees={assignees}
        dueDate={dueDate}
        progress={progress}
        commentCount={commentCount}
      />
    </div>
  )
}

function EpicRow({ epicId, projectId }: { epicId: string; projectId: string }) {
  const { tickets } = useAppStore()
  const epic = tickets.find((t) => t.id === epicId && t.projectId === projectId)
  if (!epic) return null
  return (
    <div className="flex items-center gap-1.5 min-w-0" title={`Parent epic: ${epic.title}`}>
      <EpicIcon />
      <span className="text-[11px] text-text-secondary truncate">{epic.title}</span>
    </div>
  )
}

function PersonIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" className="text-text-subtle shrink-0">
      <circle cx="8" cy="5" r="2.6" stroke="currentColor" strokeWidth="1.3" />
      <path d="M3 14c0-2.8 2.2-4.5 5-4.5s5 1.7 5 4.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

function EpicIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" className="text-text-subtle shrink-0">
      <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.3" />
      <path d="M5.5 6h5M5.5 8.5h5M5.5 11h3" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  )
}

function PointsIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.3" />
      <path d="M8 5v6M6 6.5c0-.9.9-1.5 2-1.5s2 .5 2 1.3c0 1.7-4 .8-4 2.5 0 .8.9 1.3 2 1.3s2-.6 2-1.5" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
    </svg>
  )
}

export function CommentIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className="text-text-subtle shrink-0">
      <path
        d="M2.5 4.5A1.5 1.5 0 0 1 4 3h8a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 12 11H6.5L3.5 13.3V11H4a1.5 1.5 0 0 1-1.5-1.5v-5Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CalendarIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" className="text-text-subtle shrink-0">
      <rect x="2.5" y="3.5" width="11" height="10" rx="1.3" stroke="currentColor" strokeWidth="1.2" />
      <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}
