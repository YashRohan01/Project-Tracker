import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ListSkeleton } from './Skeleton'
import { useNavigate } from 'react-router-dom'
import { useAppStore } from '../store/AppStore'
import { Avatar } from './Avatar'
import { GitHubIcon } from './GitHubIcon'
import { AssigneePicker } from './AssigneePicker'
import { TicketPicker } from './TicketPicker'
import { LabelPicker } from './LabelPicker'
import { RadioList } from './RadioList'
import { ticketOption } from '../lib/ticketOption'
import { MemberRadioList } from './MemberRadioList'
import { IssueTypeBadge, PriorityBadge, PriorityIcon, priorityColor, tint } from './Badges'
import { renderLightMarkdown } from '../lib/markdown'
import { MarkdownEditor } from './MarkdownEditor'
import { downloadFile, formatBytes, readFileAsDataUrl } from '../lib/files'
import { ConfirmDialog } from './ConfirmDialog'
import { attachmentsApi, ticketsApi, type GitHubCommit } from '../lib/api'
import { IconCalendar } from './ActionIcons'
import { useTicketViewMode } from '../lib/preferences'
import { NewTicketModal } from './NewTicketModal'
import { MainAreaOverlay } from './MainAreaOverlay'
import { CommentThread } from './CommentThread'
import { FilePreviewModal } from './FilePreviewModal'
import { canPreviewFile } from '../lib/filePreview'
import { TicketTypePicker } from './TicketTypePicker'
import type { Attachment, Priority } from '../types'

const IMAGE_FILE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i

function EditToggle({ editing, onClick }: { editing: boolean; onClick: () => void }) {
  return (
    <button
      // Keep focus where it is: pressing "Done" must not first blur the field
      // being edited (its blur handler would close the editor, and this click
      // would then re-open it).
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="flex items-center gap-1 text-[11px] font-medium text-brand hover:underline shrink-0"
    >
      {!editing && (
        <svg width="11" height="11" viewBox="0 0 16 16" fill="none">
          <path d="M11.5 2.5a1.4 1.4 0 0 1 2 2L5 13l-3 1 1-3 8.5-8.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      )}
      {editing ? 'Done' : 'Edit'}
    </button>
  )
}

function CloudIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="shrink-0">
      <path
        d="M4.8 11.5a2.8 2.8 0 0 1-.3-5.58 3.4 3.4 0 0 1 6.53-1.37A2.6 2.6 0 0 1 11.8 9.7a2.6 2.6 0 0 1-.3 1.8H4.8Z"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function EyeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  )
}

function DownloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
      <path d="M8 2v8M5 7l3 3 3-3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 13h10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

// Small glyphs for the enlarged view's section headers and detail values.
function Glyph({ d, size = 15 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className="shrink-0" aria-hidden="true">
      <path d={d} stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
const ICON = {
  doc: 'M4 2.5h5l3 3V13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1ZM9 2.5V6h3M5.5 8.5h5M5.5 11h3.5',
  clip: 'M10.5 5.5 6 10a1.4 1.4 0 0 0 2 2l5-5a2.8 2.8 0 0 0-4-4L3.8 8.2a4.2 4.2 0 0 0 6 6l3.7-3.7',
  chat: 'M2.5 4.5A1.5 1.5 0 0 1 4 3h8a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 12 11H6.5L3.5 13.3V11H4a1.5 1.5 0 0 1-1.5-1.5v-5Z',
  history: 'M2.8 8a5.2 5.2 0 1 0 1.5-3.7M2.5 2.8v2.6h2.6M8 5.2V8l2 1.3',
  list: 'M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01',
  commit: 'M8 5.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM1.5 8h4M10.5 8h4',
  tree: 'M3.5 2.5v9a1 1 0 0 0 1 1h3M3.5 6.5h4M10 4.5h3.5M10 8.5h3.5M10 12.5h3.5',
  tag: 'M2.5 8.2V3.5a1 1 0 0 1 1-1h4.7l5.3 5.3a1 1 0 0 1 0 1.4l-4.3 4.3a1 1 0 0 1-1.4 0L2.5 8.2ZM5.5 5.5h.01',
  link: 'M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2.2-2.2a2.6 2.6 0 0 0-3.7-3.7l-.6.6M9.2 6.8a2.6 2.6 0 0 0-3.7 0L3.3 9a2.6 2.6 0 0 0 3.7 3.7l.6-.6',
  hash: 'M6 2.5 4.8 13.5M11.2 2.5 10 13.5M3 6h10.5M2.5 10H13',
  cal: 'M2.5 4.5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-8ZM2.5 7h11M5.5 2v3M10.5 2v3',
  upload: 'M8 10.5V2.5M5 5.5l3-3 3 3M2.5 10.5v2a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-2',
  back: 'M13 8H3M7 4 3 8l4 4',
  copy: 'M5.5 5.5h7a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-7ZM10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2',
  trash: 'M3 4.5h10M6.5 4.5V3a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v1.5M4.5 4.5l.6 8.1a1 1 0 0 0 1 .9h3.8a1 1 0 0 0 1-.9l.6-8.1M6.8 7v4M9.2 7v4',
  arrow: 'M3 8h10M9 4l4 4-4 4',
  info: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12ZM8 7.3v3.7M8 5.2h.01',
  person: 'M8 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM3.5 13.5c.6-2.3 2.3-3.5 4.5-3.5s3.9 1.2 4.5 3.5',
  chevron: 'M6 3.5 10.5 8 6 12.5',
  image: 'M3.5 2.5h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1ZM2.5 11l3.2-3.2a1 1 0 0 1 1.4 0L11 11.7M9.5 10.2l1.2-1.2a1 1 0 0 1 1.4 0l1.4 1.4M10.2 5.8h.01',
  plus: 'M8 3v10M3 8h10',
}

function CloudUploadIcon() {
  return (
    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" className="shrink-0 text-text-subtle" aria-hidden="true">
      <path d="M7 18.5a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.5 1.46A3.75 3.75 0 0 1 17.25 18.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 20.5v-7M9.2 16l2.8-2.8 2.8 2.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024

/** A file picked for upload that's still waiting for its title/comment to be confirmed. */
interface PendingAttachment {
  localId: string
  file: File
  title: string
  comment: string
}

function formatDate(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function relativeTime(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime()
  const mins = Math.round(diffMs / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.round(hrs / 24)
  if (days < 30) return `${days}d ago`
  return formatDate(iso)
}

export function TicketDetailFlyout({
  ticketId,
  onClose,
  backLabel = 'Back to tickets',
}: {
  ticketId: string
  onClose: () => void
  /** The enlarged view's "back" link text — where closing it returns you. */
  backLabel?: string
}) {
  const navigate = useNavigate()
  const {
    tickets,
    stages,
    comments,
    attachments,
    timeline,
    users,
    currentUser,
    getUser,
    getProject,
    getProjectPath,
    updateTicket,
    moveTicket,
    addAttachment,
    removeAttachment,
    deleteTicket,
  } = useAppStore()

  const ticket = tickets.find((t) => t.id === ticketId)
  const [titleDraft, setTitleDraft] = useState(ticket?.title ?? '')
  const [descDraft, setDescDraft] = useState(ticket?.description ?? '')
  const [editingTitle, setEditingTitle] = useState(false)
  const [editingDesc, setEditingDesc] = useState(false)
  const [editingDetails, setEditingDetails] = useState(false)
  const [editingAssignees, setEditingAssignees] = useState(false)
  const [editingLabels, setEditingLabels] = useState(false)
  const [editingLinks, setEditingLinks] = useState(false)
  const [commits, setCommits] = useState<GitHubCommit[]>([])
  const [commitsLoading, setCommitsLoading] = useState(false)
  const [commitsError, setCommitsError] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingAttachment[]>([])
  const [uploadingId, setUploadingId] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [cloning, setCloning] = useState(false)
  const [draggingFiles, setDraggingFiles] = useState(false)
  const [previewing, setPreviewing] = useState<Attachment | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [viewMode, setViewMode] = useTicketViewMode()
  const fullscreen = viewMode === 'fullscreen'

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmingDelete && !cloning) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, confirmingDelete, cloning])

  const linkedProject = ticket ? getProject(ticket.projectId) : undefined
  const hasGithubRepo = Boolean(linkedProject?.githubRepo)

  useEffect(() => {
    if (!ticketId || !hasGithubRepo) {
      setCommits([])
      setCommitsError(null)
      return
    }
    let cancelled = false
    setCommitsLoading(true)
    setCommitsError(null)
    ticketsApi
      .githubCommits(ticketId)
      .then((items) => {
        if (!cancelled) setCommits(items)
      })
      .catch((err) => {
        if (!cancelled) setCommitsError(err instanceof Error ? err.message : 'Failed to load commits.')
      })
      .finally(() => {
        if (!cancelled) setCommitsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [ticketId, hasGithubRepo, linkedProject?.githubRepo])

  if (!ticket) return null

  // Reseed from the live ticket each time editing starts, so a description
  // changed elsewhere since this flyout mounted isn't overwritten by a stale draft.
  const startEditingDesc = () => {
    setDescDraft(ticket.description)
    setEditingDesc(true)
  }
  const commitDesc = () => {
    setEditingDesc(false)
    if (descDraft !== ticket.description) updateTicket(ticket.id, { description: descDraft }, `updated the description`)
  }

  const project = linkedProject
  // A story's own stage set lives on the project's top-level board; a
  // task/bug moves through its parent story's own independent board instead.
  // Epics and releases don't sit on any board, so they carry no visible stage.
  const stageOwnerTicketId = ticket.type === 'task' || ticket.type === 'bug' ? ticket.storyId : null
  const showStageField = ticket.type === 'story' || ticket.type === 'task' || ticket.type === 'bug'
  const boardStages = stages
    .filter((s) => s.projectId === ticket.projectId && s.ownerTicketId === stageOwnerTicketId)
    .sort((a, b) => a.order - b.order)
  const assignees = users.filter((u) => ticket.assignedToIds.includes(u.id))
  const reportTo = getUser(ticket.reportToId)
  const epic = ticket.epicId ? tickets.find((t) => t.id === ticket.epicId) : null
  const story = ticket.storyId ? tickets.find((t) => t.id === ticket.storyId) : null
  const parentTask = ticket.parentId ? tickets.find((t) => t.id === ticket.parentId) : null
  const release = ticket.releaseId ? tickets.find((t) => t.id === ticket.releaseId) : null
  const projectReleases = tickets.filter((t) => t.projectId === ticket.projectId && t.type === 'release')
  const childIssues = tickets.filter(
    (t) => t.epicId === ticket.id || t.storyId === ticket.id || t.parentId === ticket.id || t.releaseId === ticket.id,
  )
  const canClone = project?.status !== 'archived'
  const projectMembers = users.filter((u) => project?.memberIds.includes(u.id) || ticket.assignedToIds.includes(u.id))
  const projectEpics = tickets.filter((t) => t.projectId === ticket.projectId && t.type === 'epic' && t.id !== ticket.id)
  const projectStoriesForTask = tickets.filter((t) => t.projectId === ticket.projectId && t.type === 'story' && t.id !== ticket.id)
  const projectParentCandidates = tickets.filter((t) => t.projectId === ticket.projectId && t.id !== ticket.id)
  const linkCandidates = tickets.filter((t) => t.projectId === ticket.projectId && t.id !== ticket.id)
  const linkedTickets = tickets.filter((t) => ticket.linkedTicketIds.includes(t.id))
  const labelSuggestions = Array.from(
    new Set(tickets.filter((t) => t.projectId === ticket.projectId).flatMap((t) => t.labels)),
  ).sort()

  const ticketComments = comments.filter((c) => c.ticketId === ticket.id)
  const ticketAttachments = attachments.filter((a) => a.ticketId === ticket.id)
  const ticketTimeline = timeline
    .filter((tl) => tl.ticketId === ticket.id)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))

  function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || !ticket) return
    const additions: PendingAttachment[] = []
    for (const file of Array.from(fileList)) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        alert(`${file.name} is larger than 5MB and was skipped.`)
        continue
      }
      additions.push({
        localId: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
        file,
        title: file.name,
        comment: '',
      })
    }
    setPending((prev) => [...prev, ...additions])
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function updatePending(localId: string, patch: Partial<Pick<PendingAttachment, 'title' | 'comment'>>) {
    setPending((prev) => prev.map((p) => (p.localId === localId ? { ...p, ...patch } : p)))
  }

  async function uploadPending(item: PendingAttachment) {
    if (!ticket) return
    setUploadingId(item.localId)
    try {
      const dataUrl = await readFileAsDataUrl(item.file)
      await addAttachment(ticket.id, {
        name: item.title.trim() || item.file.name,
        fileName: item.file.name,
        comment: item.comment.trim(),
        sizeBytes: item.file.size,
        dataUrl,
      })
      setPending((prev) => prev.filter((p) => p.localId !== item.localId))
    } finally {
      setUploadingId(null)
    }
  }

  if (cloning) {
    return (
      <NewTicketModal
        projectId={ticket.projectId}
        defaultStageId={ticket.stageId}
        cloneFrom={ticket}
        onClose={() => setCloning(false)}
      />
    )
  }

  // In the enlarged view every block is a white card whose header carries an icon; in the side
  // panel the same blocks are plain sections stacked in one column.
  const card = 'mb-4 rounded-xl border border-border-subtle bg-canvas-surface p-5 shadow-xs'
  const sectionHead = (label: ReactNode, icon?: string, action?: ReactNode) => (
    <div className={`flex items-center justify-between ${fullscreen ? 'mb-3' : 'mb-1.5'}`}>
      <div
        className={`flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide ${
          fullscreen ? 'text-text-primary' : 'text-text-subtle'
        }`}
      >
        {fullscreen && icon && (
          <span className="text-text-subtle">
            <Glyph d={icon} />
          </span>
        )}
        {label}
      </div>
      {action}
    </div>
  )
  // Commits and Attachments: a card with a tinted header strip (title, count, optional hint
  // and action) over a list of bordered rows.
  const stripCard = `${fullscreen ? 'mb-4' : 'mb-5'} overflow-hidden rounded-xl border border-border-subtle bg-canvas-surface`
  const stripHead = (icon: ReactNode, title: string, count: ReactNode, hint?: ReactNode, action?: ReactNode) => (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border-subtle bg-canvas-sunken/60 px-4 py-2.5">
      <span className="text-text-primary">{icon}</span>
      <span className="text-sm font-bold text-text-primary">{title}</span>
      <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand/10 px-1.5 text-[11px] font-semibold text-brand">{count}</span>
      {hint}
      {action && <span className="ml-auto">{action}</span>}
    </div>
  )
  // A detail value with a leading icon in the enlarged view (plain text in the side panel).
  const withIcon = (icon: string, value: ReactNode) =>
    fullscreen ? (
      <span className="flex items-center gap-2 text-sm text-text-primary">
        <span className="text-text-subtle">
          <Glyph d={icon} size={14} />
        </span>
        {value}
      </span>
    ) : (
      <span className="text-sm text-text-primary">{value}</span>
    )
  // An empty-state line, with its icon in the enlarged view.
  const emptyNote = (icon: string, text: string) => (
    <p className="flex items-center gap-1.5 text-sm text-text-subtle italic">
      {fullscreen && <Glyph d={icon} size={14} />}
      {text}
    </p>
  )

  // Drop files anywhere on it, or click it (or its button) to pick them.
  const dropZone = () => (
    <div
      role="button"
      tabIndex={0}
      onClick={() => fileInputRef.current?.click()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          fileInputRef.current?.click()
        }
      }}
      onDragOver={(e) => {
        e.preventDefault()
        setDraggingFiles(true)
      }}
      onDragLeave={() => setDraggingFiles(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDraggingFiles(false)
        handleFilesSelected(e.dataTransfer.files)
      }}
      className={`flex cursor-pointer items-center gap-4 rounded-lg border-2 border-dashed px-5 transition-colors py-6 ${
        draggingFiles ? 'border-brand bg-brand/5' : 'border-border-bold/70 bg-canvas-base/40 hover:border-brand/60'
      }`}
    >
      <CloudUploadIcon />
      <div className="min-w-0 flex-1 text-center">
        <p className="text-sm italic text-text-subtle">No files attached.</p>
        <p className="text-xs text-text-subtle">Drag and drop files here or click to upload.</p>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          fileInputRef.current?.click()
        }}
        className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-brand/50 bg-canvas-surface px-3 text-xs font-medium text-brand hover:bg-brand/5"
      >
        <Glyph d={ICON.upload} size={13} />
        Add files
      </button>
    </div>
  )

  const startEditingTitle = () => {
    setTitleDraft(ticket.title)
    setEditingTitle(true)
  }
  const commitTitle = () => {
    setEditingTitle(false)
    if (titleDraft.trim() && titleDraft !== ticket.title) updateTicket(ticket.id, { title: titleDraft.trim() }, `renamed the title`)
  }
  const titleSection = (
    <div className={`flex items-center gap-2 ${fullscreen ? 'mb-2' : 'mb-4'}`}>
      {editingTitle ? (
        <input
          autoFocus
          value={titleDraft}
          onChange={(e) => setTitleDraft(e.target.value)}
          onBlur={commitTitle}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') {
              // Esc cancels the rename instead of closing the whole ticket.
              e.stopPropagation()
              setTitleDraft(ticket.title)
              setEditingTitle(false)
            }
          }}
          className={`min-w-0 flex-1 ${fullscreen ? 'text-2xl' : 'text-xl'} font-bold text-text-primary border border-focus-ring rounded px-2 py-1`}
        />
      ) : (
        <h2 className={`min-w-0 break-words ${fullscreen ? 'text-2xl' : 'text-xl'} font-bold text-text-primary py-1`}>{ticket.title}</h2>
      )}
      <EditToggle editing={editingTitle} onClick={editingTitle ? commitTitle : startEditingTitle} />
    </div>
  )

  const chipsSection = (
    (epic || story || parentTask) && (
            <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              {epic && (
                <div className="flex items-center">
                  <span className="text-text-subtle mr-2">Epic</span>
                  <span className="inline-block rounded px-2 py-0.5 text-xs font-medium bg-type-epic/10 text-type-epic">{epic.title}</span>
                </div>
              )}
              {story && (
                <div className="flex items-center">
                  <span className="flex items-center gap-1.5 text-text-subtle mr-2">
                    {fullscreen && <Glyph d={ICON.doc} size={14} />}
                    Story
                  </span>
                  <span className="inline-block rounded px-2 py-0.5 text-xs font-medium bg-type-story/10 text-type-story">{story.title}</span>
                </div>
              )}
              {parentTask && (
                <div className="flex items-center">
                  <span className="text-text-subtle mr-2">Parent</span>
                  <span className="inline-block rounded px-2 py-0.5 text-xs font-medium bg-highlight/10 text-highlight">
                    {parentTask.key} · {parentTask.title}
                  </span>
                </div>
              )}
            </div>
          )
  )

  const descriptionSection = (
          <div className={fullscreen ? card : 'mb-5'}>
            {sectionHead(
              'Description',
              ICON.doc,
              <EditToggle editing={editingDesc} onClick={editingDesc ? commitDesc : startEditingDesc} />,
            )}
            {editingDesc ? (
              <MarkdownEditor
                autoFocus
                rows={fullscreen ? 8 : 4}
                value={descDraft}
                onChange={setDescDraft}
                onBlur={commitDesc}
              />
            ) : ticket.description ? (
              <div
                onClick={startEditingDesc}
                className="text-sm text-text-primary rounded px-2 -mx-2 py-1 cursor-text hover:bg-canvas-base"
                dangerouslySetInnerHTML={{ __html: renderLightMarkdown(ticket.description) }}
              />
            ) : (
              <p
                onClick={startEditingDesc}
                className="text-sm text-text-subtle italic rounded px-2 -mx-2 py-1 cursor-text hover:bg-canvas-base"
              >
                Add a description…
              </p>
            )}
          </div>
  )

  const detailsSection = (
          <>
          {sectionHead('Details', ICON.list, <EditToggle editing={editingDetails} onClick={() => setEditingDetails((v) => !v)} />)}
          <div className={`grid ${fullscreen ? 'grid-cols-1 gap-y-4' : 'grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 mb-5 bg-canvas-base rounded-md p-3'}`}>
            {showStageField && (
              <Field label="Stage">
                <RadioList
                  name="ticket-stage"
                  value={ticket.stageId}
                  onChange={(v) => moveTicket(ticket.id, v)}
                  options={boardStages.map((s) => ({ value: s.id, label: s.name }))}
                />
              </Field>
            )}
            <Field label="Priority">
              {editingDetails ? (
                <div className="flex flex-nowrap gap-1">
                  {(['Low', 'Medium', 'High'] as Priority[]).map((p) => {
                    const color = priorityColor[p]
                    const selected = ticket.priority === p
                    return (
                      <label key={p} className="cursor-pointer">
                        <input
                          type="radio"
                          name="ticket-priority"
                          checked={selected}
                          onChange={() => updateTicket(ticket.id, { priority: p }, `set priority to ${p}`)}
                          className="sr-only peer"
                        />
                        <span
                          style={{ borderColor: color, background: tint(color, selected ? 14 : 6), color }}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-focus-ring ${
                            selected ? 'border-2' : 'border'
                          }`}
                        >
                          <PriorityIcon priority={p} />
                          {p}
                        </span>
                      </label>
                    )
                  })}
                </div>
              ) : (
                <PriorityBadge priority={ticket.priority} />
              )}
            </Field>
            <Field label="Assigned to">
              {assignees.length === 0 ? (
                <div className="flex items-center gap-2 h-8">
                  <Avatar size={22} />
                  <span className="text-sm text-text-primary">Unassigned</span>
                </div>
              ) : (
                <div className="flex items-center gap-x-2 gap-y-1 min-h-8 flex-wrap">
                  {assignees.map((u) => (
                    <div key={u.id} className="flex items-center gap-1">
                      <Avatar user={u} size={22} />
                      <span className="text-sm text-text-primary">{u.name}</span>
                    </div>
                  ))}
                </div>
              )}
              {!ticket.assignedToIds.includes(currentUser.id) && (
                <button
                  type="button"
                  onClick={() => {
                    const next = [...ticket.assignedToIds, currentUser.id]
                    updateTicket(
                      ticket.id,
                      { assignedToIds: next },
                      `assigned to ${next.map((id) => getUser(id)?.name).filter(Boolean).join(', ')}`,
                    )
                  }}
                  className="text-xs font-medium text-brand hover:underline cursor-pointer"
                >
                  Assign to me
                </button>
              )}
            </Field>
            <Field label="Report to">
              {editingDetails ? (
                <MemberRadioList
                  name="ticket-report-to"
                  members={projectMembers}
                  value={ticket.reportToId ?? ''}
                  onChange={(v) => updateTicket(ticket.id, { reportToId: v || null }, `set report-to to ${getUser(v)?.name ?? 'nobody'}`)}
                />
              ) : (
                <div className="flex items-center gap-2 h-8">
                  <Avatar user={reportTo} size={22} />
                  <span className="text-sm text-text-primary">{reportTo?.name ?? '—'}</span>
                </div>
              )}
            </Field>
            {ticket.type === 'story' && (
              <Field label="Epic">
                {editingDetails ? (
                  <RadioList
                    name="ticket-epic"
                    allowNone
                    searchable
                    searchPlaceholder="Search epics…"
                    value={ticket.epicId ?? ''}
                    onChange={(v) => updateTicket(ticket.id, { epicId: v || null }, 'changed parent epic')}
                    options={projectEpics.map(ticketOption)}
                  />
                ) : (
                  <span className="text-sm text-text-primary">{epic?.title ?? '—'}</span>
                )}
              </Field>
            )}
            {ticket.type === 'epic' && (
              <Field label="Release">
                {editingDetails ? (
                  <RadioList
                    name="ticket-release"
                    allowNone
                    value={ticket.releaseId ?? ''}
                    onChange={(v) => updateTicket(ticket.id, { releaseId: v || null }, 'changed release')}
                    options={projectReleases.map((r) => ({ value: r.id, label: r.title }))}
                  />
                ) : (
                  <span className="text-sm text-text-primary">{release?.title ?? '—'}</span>
                )}
              </Field>
            )}
            {(ticket.type === 'task' || ticket.type === 'bug') && (
              <>
                <Field label="Story">
                  {editingDetails ? (
                    <RadioList
                      name="ticket-story"
                      allowNone
                      searchable
                      searchPlaceholder="Search stories…"
                      value={ticket.storyId ?? ''}
                      onChange={(v) => updateTicket(ticket.id, { storyId: v || null }, 'changed parent story')}
                      options={projectStoriesForTask.map(ticketOption)}
                    />
                  ) : (
                    withIcon(ICON.doc, story?.title ?? '—')
                  )}
                </Field>
                <Field label="Epic">
                  {editingDetails ? (
                    <RadioList
                      name="ticket-epic"
                      allowNone
                      searchable
                      searchPlaceholder="Search epics…"
                      value={ticket.epicId ?? ''}
                      onChange={(v) => updateTicket(ticket.id, { epicId: v || null }, 'changed parent epic')}
                      options={projectEpics.map(ticketOption)}
                    />
                  ) : (
                    <span className="text-sm text-text-primary">{epic?.title ?? '—'}</span>
                  )}
                </Field>
              </>
            )}
            {ticket.type !== 'epic' && ticket.type !== 'release' && (
              <Field label="Parent task" className={fullscreen ? undefined : 'sm:col-span-2'}>
                {editingDetails ? (
                  <RadioList
                    name="ticket-parent-task"
                    allowNone
                    searchable
                    searchPlaceholder="Search tickets…"
                    value={ticket.parentId ?? ''}
                    onChange={(v) => updateTicket(ticket.id, { parentId: v || null }, 'changed parent task')}
                    options={projectParentCandidates.map((t) => ({
                      value: t.id,
                      label: `${t.key} · ${t.title}`,
                      ticketKey: t.key,
                      content: (
                        <>
                          <span className="font-mono text-xs text-text-subtle shrink-0">{t.key}</span>
                          <span className="text-text-primary truncate">{t.title}</span>
                        </>
                      ),
                    }))}
                  />
                ) : (
                  <span className="text-sm text-text-primary">
                    {parentTask ? `${parentTask.key} · ${parentTask.title}` : '—'}
                  </span>
                )}
              </Field>
            )}
            <Field label="Start date">
              {editingDetails ? (
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-subtle pointer-events-none">
                    <IconCalendar />
                  </span>
                  <input
                    type="date"
                    value={ticket.startDate ? ticket.startDate.slice(0, 10) : ''}
                    onChange={(e) => updateTicket(ticket.id, { startDate: e.target.value ? new Date(e.target.value).toISOString() : null }, 'changed start date')}
                    className="w-full h-9 text-sm border border-border-subtle rounded-full pl-9 pr-3.5 bg-canvas-surface focus:border-focus-ring focus:outline-none"
                  />
                </div>
              ) : (
                withIcon(ICON.cal, formatDate(ticket.startDate))
              )}
            </Field>
            <Field label="Due date">
              {editingDetails ? (
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-subtle pointer-events-none">
                    <IconCalendar />
                  </span>
                  <input
                    type="date"
                    value={ticket.dueDate ? ticket.dueDate.slice(0, 10) : ''}
                    onChange={(e) => updateTicket(ticket.id, { dueDate: e.target.value ? new Date(e.target.value).toISOString() : null }, 'changed due date')}
                    className="w-full h-9 text-sm border border-border-subtle rounded-full pl-9 pr-3.5 bg-canvas-surface focus:border-focus-ring focus:outline-none"
                  />
                </div>
              ) : (
                withIcon(ICON.cal, formatDate(ticket.dueDate))
              )}
            </Field>
            {ticket.type !== 'epic' && (
              <Field label="Story points">
                {editingDetails ? (
                  <input
                    type="number"
                    min={0}
                    value={ticket.storyPoints ?? ''}
                    onChange={(e) => updateTicket(ticket.id, { storyPoints: e.target.value ? Number(e.target.value) : null }, 'changed story points')}
                    className="w-full h-9 text-sm border border-border-subtle rounded-full px-3.5 bg-canvas-surface focus:border-focus-ring focus:outline-none"
                  />
                ) : (
                  withIcon(ICON.hash, ticket.storyPoints ?? '—')
                )}
              </Field>
            )}
          </div>
          </>
  )

  const assigneesSection = (
            <div className="mb-5">
              {sectionHead(
                `Assigned to (${assignees.length})`,
                undefined,
                <EditToggle editing={editingAssignees} onClick={() => setEditingAssignees((v) => !v)} />,
              )}
              {editingAssignees ? (
                <AssigneePicker
                  members={projectMembers}
                  selectedIds={ticket.assignedToIds}
                  onToggle={(userId) => {
                    const next = ticket.assignedToIds.includes(userId)
                      ? ticket.assignedToIds.filter((id) => id !== userId)
                      : [...ticket.assignedToIds, userId]
                    updateTicket(
                      ticket.id,
                      { assignedToIds: next },
                      `assigned to ${next.map((id) => getUser(id)?.name).filter(Boolean).join(', ') || 'nobody'}`,
                    )
                  }}
                />
              ) : assignees.length === 0 ? (
                <p className="text-sm text-text-subtle italic">Unassigned.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {assignees.map((u) => (
                    <span key={u.id} className="flex items-center gap-1.5 text-sm text-text-primary bg-canvas-base rounded-full pl-1 pr-2 py-0.5">
                      <Avatar user={u} size={18} />
                      {u.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
  )

  const labelsSection = (
          <div className="mb-5">
            {sectionHead('Labels', undefined, <EditToggle editing={editingLabels} onClick={() => setEditingLabels((v) => !v)} />)}
            {editingLabels ? (
              <LabelPicker
                labels={ticket.labels}
                suggestions={labelSuggestions}
                onChange={(labels) => updateTicket(ticket.id, { labels }, 'updated labels')}
              />
            ) : ticket.labels.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {ticket.labels.map((l) => (
                  <span key={l} className="text-xs bg-canvas-sunken text-text-secondary rounded-full px-2 py-0.5">
                    {l}
                  </span>
                ))}
              </div>
            ) : (
              emptyNote(ICON.tag, 'No labels.')
            )}
          </div>
  )

  const linksSection = (
          <div className="mb-5">
            {sectionHead(
              `Linked issues (${linkedTickets.length})`,
              undefined,
              <EditToggle editing={editingLinks} onClick={() => setEditingLinks((v) => !v)} />,
            )}
            {editingLinks ? (
              <TicketPicker
                candidates={linkCandidates}
                selectedIds={ticket.linkedTicketIds}
                onToggle={(otherId) => {
                  const next = ticket.linkedTicketIds.includes(otherId)
                    ? ticket.linkedTicketIds.filter((id) => id !== otherId)
                    : [...ticket.linkedTicketIds, otherId]
                  updateTicket(ticket.id, { linkedTicketIds: next }, 'updated linked issues')
                }}
              />
            ) : linkedTickets.length > 0 ? (
              <div className="border border-border-subtle rounded-md divide-y divide-border-subtle">
                {linkedTickets.map((c) => (
                  <div key={c.id} className="flex items-center gap-2 px-2.5 py-2 text-sm">
                    <IssueTypeBadge type={c.type} />
                    <span className="font-mono text-xs text-text-subtle">{c.key}</span>
                    <span className="text-text-primary truncate flex-1">{c.title}</span>
                  </div>
                ))}
              </div>
            ) : (
              emptyNote(ICON.link, 'No linked issues.')
            )}
          </div>
  )

  const commitsSection = (
    hasGithubRepo && (
      <div className={stripCard}>
        {stripHead(
          <GitHubIcon size={16} />,
          'GitHub Commits',
          commitsLoading ? '…' : commits.length,
          <span className="flex items-center gap-1 text-xs text-text-subtle">
            <Glyph d={ICON.info} size={13} />
            Mention <span className="font-mono">{ticket.key}</span> in a commit message to see it here.
          </span>,
        )}
        <div className="space-y-2 p-3">
          {commitsLoading ? (
            <ListSkeleton rows={2} label="Loading commits" />
          ) : commitsError ? (
            <p className="px-1 text-sm text-destructive-text">{commitsError}</p>
          ) : commits.length === 0 ? (
            <p className="px-1 text-sm text-text-subtle italic">No commits mention this ticket yet.</p>
          ) : (
            commits.map((c) => (
              <a
                key={c.sha}
                href={c.url}
                target="_blank"
                rel="noreferrer"
                title="Open this commit on GitHub"
                className="group flex items-center gap-3 rounded-lg border border-border-subtle px-3 py-2.5 transition-colors hover:border-brand/40 hover:bg-brand/[0.03]"
              >
                <span className="shrink-0 rounded-md bg-brand/10 px-2 py-1 font-mono text-xs font-semibold text-brand">{c.shortSha}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-text-primary" title={c.message}>
                    {c.message}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-text-subtle">
                    <Glyph d={ICON.person} size={12} />
                    {c.author || 'Unknown'}
                    {c.authoredAt ? ` · ${relativeTime(c.authoredAt)}` : ''}
                  </p>
                </div>
                <span className="shrink-0 text-text-subtle transition-colors group-hover:text-brand">
                  <Glyph d={ICON.chevron} size={15} />
                </span>
              </a>
            ))
          )}
        </div>
      </div>
    )
  )

  const childrenSection = (
    childIssues.length > 0 && (
            <div className={fullscreen ? card : 'mb-5'}>
              {sectionHead(`Child issues (${childIssues.length})`, ICON.tree)}
              <div className="border border-border-subtle rounded-md divide-y divide-border-subtle">
                {childIssues.map((c) => (
                  <div key={c.id} className="flex items-center gap-2 px-2.5 py-2 text-sm">
                    <IssueTypeBadge type={c.type} />
                    <span className="font-mono text-xs text-text-subtle">{c.key}</span>
                    <span className="text-text-primary truncate flex-1">{c.title}</span>
                  </div>
                ))}
              </div>
            </div>
          )
  )

  const attachmentsSection = (
    <div className={stripCard}>
      {stripHead(
        <Glyph d={ICON.clip} size={16} />,
        'Attachments',
        ticketAttachments.length,
        undefined,
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
        >
          <Glyph d={ICON.plus} size={13} />
          Add files
        </button>,
      )}
      <input ref={fileInputRef} type="file" multiple className="hidden" onChange={(e) => handleFilesSelected(e.target.files)} />
      <div className="space-y-2 p-3">
        {ticketAttachments.length === 0 && pending.length === 0 &&
          (fullscreen ? (
            dropZone()
          ) : (
            <p className="flex items-center gap-1.5 px-1 text-sm text-text-subtle italic">
              <CloudIcon />
              No files attached.
            </p>
          ))}
        {ticketAttachments.map((a) => {
          const uploader = getUser(a.uploadedById)
          const isImage = IMAGE_FILE.test(a.fileName)
          const previewable = canPreviewFile(a.fileName)
          return (
            <div key={a.id} className="flex items-center gap-3 rounded-lg border border-border-subtle px-3 py-3">
              <button
                type="button"
                onClick={() => setPreviewing(a)}
                title={previewable ? `Preview ${a.fileName}` : a.fileName}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand hover:bg-brand/15"
              >
                <Glyph d={isImage ? ICON.image : ICON.doc} size={17} />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewing(a)}
                    className="truncate text-left text-sm font-semibold text-text-primary hover:text-brand hover:underline"
                  >
                    {a.name}
                  </button>
                  <span className="shrink-0 text-xs text-text-subtle">{formatBytes(a.sizeBytes)}</span>
                </div>
                {a.comment && <p className="mt-0.5 text-xs text-text-secondary">{a.comment}</p>}
                <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] text-text-subtle">
                  <Glyph d={isImage ? ICON.image : ICON.doc} size={12} />
                  <span className="truncate" title={a.fileName}>
                    {a.fileName}
                  </span>
                  <span className="shrink-0">· {uploader?.name ?? 'Unknown'}</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {previewable && (
                  <button
                    type="button"
                    onClick={() => setPreviewing(a)}
                    className="grid h-8 w-8 place-items-center rounded-md text-brand hover:bg-brand/10"
                    title={`Preview ${a.fileName}`}
                  >
                    <EyeIcon />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => downloadFile(async () => (await attachmentsApi.get(a.id)).dataUrl, a.fileName)}
                  className="grid h-8 w-8 place-items-center rounded-md text-brand hover:bg-brand/10"
                  title={`Download ${a.fileName}`}
                >
                  <DownloadIcon />
                </button>
                <span className="h-5 w-px bg-border-subtle" aria-hidden="true" />
                <button
                  onClick={() => removeAttachment(a.id)}
                  className="grid h-8 w-8 place-items-center rounded-md text-destructive-text hover:bg-destructive-bg"
                  title="Remove attachment"
                >
                  <Glyph d={ICON.trash} size={15} />
                </button>
              </div>
            </div>
          )
        })}
              {pending.length > 0 && (
                <div className="border border-dashed border-border-bold rounded-md divide-y divide-border-subtle">
                  {pending.map((p) => (
                    <div key={p.localId} className="flex items-start gap-2.5 px-2.5 py-2.5">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <input
                            value={p.title}
                            onChange={(e) => updatePending(p.localId, { title: e.target.value })}
                            placeholder="Title"
                            className="flex-1 min-w-0 h-8 text-sm border border-border-subtle rounded-full px-3.5 focus:border-focus-ring focus:outline-none"
                          />
                          <span className="text-[11px] text-text-subtle shrink-0">{formatBytes(p.file.size)}</span>
                        </div>
                        <input
                          value={p.comment}
                          onChange={(e) => updatePending(p.localId, { comment: e.target.value })}
                          placeholder="Comment (optional)"
                          className="w-full h-8 text-sm border border-border-subtle rounded-full px-3.5 focus:border-focus-ring focus:outline-none"
                        />
                        <p className="text-[11px] text-text-subtle truncate px-0.5" title={p.file.name}>
                          {p.file.name}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <button
                          onClick={() => uploadPending(p)}
                          disabled={uploadingId === p.localId}
                          className="text-xs font-medium bg-brand text-on-brand rounded-full px-3 h-7 disabled:opacity-40"
                        >
                          {uploadingId === p.localId ? 'Uploading…' : 'Add'}
                        </button>
                        <button
                          onClick={() => setPending((prev) => prev.filter((x) => x.localId !== p.localId))}
                          className="text-[11px] text-text-subtle hover:text-destructive-text"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
      </div>
    </div>
  )

  const commentsSection = (
          <div className={fullscreen ? card : 'mb-3'}>
            {sectionHead(`Comments (${ticketComments.length})`, ICON.chat)}
            <CommentThread
              ticketId={ticket.id}
              rows={fullscreen ? 3 : 2}
              mentionUsers={projectMembers.filter((u) => u.id !== currentUser.id)}
            />
          </div>
  )

  const activitySection = (
          <div className={fullscreen ? card : 'mt-6'}>
            {sectionHead('Activity', ICON.history)}
            <div className="relative pl-4 border-l-2 border-canvas-sunken space-y-3">
              {ticketTimeline.map((tl) => {
                const actor = getUser(tl.actorId)
                if (tl.type === 'comment') return null
                return (
                  <div key={tl.id} className="relative">
                    <div className={`absolute -left-[21px] top-0.5 w-2.5 h-2.5 rounded-full ${fullscreen ? 'bg-brand' : 'bg-border-bold'}`} />
                    <div className="text-xs text-text-secondary">
                      <span className="font-medium text-text-primary">{actor?.name}</span> {tl.details}
                      <span className="text-text-subtle"> · {relativeTime(tl.timestamp)}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
  )

  const previewModal = previewing && (
    <FilePreviewModal
      title={previewing.name}
      fileName={previewing.fileName}
      sizeBytes={previewing.sizeBytes}
      loadDataUrl={async () => (await attachmentsApi.get(previewing.id)).dataUrl}
      onClose={() => setPreviewing(null)}
    />
  )
  const deleteDialog = confirmingDelete && (
    <ConfirmDialog
      title={`Delete ${ticket.key}?`}
      message="This cannot be undone."
      danger
      confirmLabel="Delete"
      onConfirm={() => {
        deleteTicket(ticket.id)
        setConfirmingDelete(false)
        onClose()
      }}
      onCancel={() => setConfirmingDelete(false)}
    />
  )
  const goToBoard =
    (ticket.type === 'story' || ticket.type === 'epic') && project
      ? () => navigate(getProjectPath(project.id, `/board/${ticket.type === 'story' ? 'story' : 'epic'}/${ticket.id}`))
      : null

  if (fullscreen) {
    const btn = 'flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors'
    const iconBtn = 'grid h-8 w-8 place-items-center rounded-md border border-border-subtle bg-canvas-surface text-text-secondary hover:border-brand hover:text-brand'
    return (
      <TicketOverlay fullscreen>
        {/* Enlarged: the ticket on the left as a column of cards, its details in a panel on the right. */}
        {/* Shown at 90% by default — the enlarged view's roomier type and spacing read best a notch smaller. */}
        <div
          className="ticket-fs relative flex h-full w-full flex-col overflow-y-auto bg-canvas-base lg:flex-row lg:overflow-hidden"
          style={{ zoom: 0.9 }}
        >
          <div className="min-w-0 flex-1 px-4 py-5 sm:px-8 lg:overflow-y-auto">
            <button
              onClick={onClose}
              className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-brand"
            >
              <Glyph d={ICON.back} size={13} />
              {backLabel}
            </button>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-text-primary">{ticket.key}</span>
                <TicketTypePicker ticket={ticket} />
              </div>
              <div className="flex items-center gap-2">
                {goToBoard && (
                  <button onClick={goToBoard} className={`${btn} border-brand/40 bg-brand/5 text-brand hover:bg-brand/10`}>
                    Go to board
                    <Glyph d={ICON.arrow} size={13} />
                  </button>
                )}
                {canClone && (
                  <button
                    onClick={() => setCloning(true)}
                    title="Create a copy of this ticket"
                    className={`${btn} border-border-subtle bg-canvas-surface text-text-secondary hover:border-brand hover:text-brand`}
                  >
                    <Glyph d={ICON.copy} size={13} />
                    Clone
                  </button>
                )}
                <button
                  onClick={() => setConfirmingDelete(true)}
                  className={`${btn} border-destructive-text/30 bg-destructive-bg text-destructive-text hover:border-destructive-text`}
                >
                  <Glyph d={ICON.trash} size={13} />
                  Delete
                </button>
                <button onClick={() => setViewMode('side')} title="Open as side panel" className={iconBtn}>
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                    <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
                    <path d="M9.5 2.5v11" />
                  </svg>
                </button>
                <button onClick={onClose} title="Close (Esc)" className={iconBtn}>
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                    <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            </div>
            <div className="mt-2">{titleSection}</div>
            {chipsSection}
            <div className="mt-4">
              {descriptionSection}
              {childrenSection}
              {commitsSection}
              {attachmentsSection}
              {commentsSection}
              {activitySection}
            </div>
          </div>
          <aside className="shrink-0 border-t border-border-subtle bg-canvas-surface p-5 lg:my-4 lg:mr-4 lg:w-[22rem] lg:overflow-y-auto lg:rounded-xl lg:border lg:shadow-xs xl:w-[24rem]">
            {detailsSection}
            <div className="my-5 border-t border-border-subtle" />
            {assigneesSection}
            {labelsSection}
            {linksSection}
          </aside>
        </div>
        {deleteDialog}
        {previewModal}
      </TicketOverlay>
    )
  }

  return (
    <TicketOverlay fullscreen={false}>
      <div className="absolute inset-0 bg-overlay" onClick={onClose} />
      <div className="relative w-full max-w-[560px] bg-canvas-surface h-full flex flex-col flyout-shadow">
        <div className="flex items-center justify-between py-3 border-b border-border-subtle shrink-0 px-4 sm:px-5">
          <div className="flex items-center gap-2 text-sm text-text-secondary">
            <span className="font-mono font-semibold text-text-primary">{ticket.key}</span>
            <TicketTypePicker ticket={ticket} />
          </div>
          <div className="flex items-center gap-1">
            {goToBoard && (
              <button
                onClick={goToBoard}
                className="flex items-center gap-1 text-xs font-medium text-brand bg-brand/10 hover:bg-brand/15 rounded-full px-3 py-1"
              >
                Go to board
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                  <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
            {canClone && (
              <button
                onClick={() => setCloning(true)}
                title="Create a copy of this ticket"
                className="flex items-center gap-1 text-xs font-medium text-text-secondary bg-canvas-sunken hover:bg-canvas-sunken/70 rounded-full px-3 py-1"
              >
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                  <rect x="5" y="5" width="9" height="9" rx="1.5" />
                  <path d="M11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5" />
                </svg>
                Clone
              </button>
            )}
            <button
              onClick={() => setConfirmingDelete(true)}
              className="text-xs font-medium text-destructive-text bg-destructive-bg hover:bg-destructive-bg/70 rounded-full px-3 py-1"
            >
              Delete
            </button>
            <button
              onClick={() => setViewMode('fullscreen')}
              title="Open full screen"
              className="w-8 h-8 grid place-items-center rounded hover:bg-canvas-sunken text-text-secondary"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                <path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9" />
              </svg>
            </button>
            <button onClick={onClose} title="Close (Esc)" className="w-8 h-8 grid place-items-center rounded hover:bg-canvas-sunken text-text-secondary">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-4 px-4 sm:px-5">
          {titleSection}
          {chipsSection}
          {descriptionSection}
          {detailsSection}
          {assigneesSection}
          {labelsSection}
          {linksSection}
          {commitsSection}
          {childrenSection}
          {attachmentsSection}
          {commentsSection}
          {activitySection}
        </div>
      </div>
      {deleteDialog}
      {previewModal}
    </TicketOverlay>
  )
}

function TicketOverlay({ fullscreen, children }: { fullscreen: boolean; children: React.ReactNode }) {
  if (fullscreen) return <MainAreaOverlay className="flex">{children}</MainAreaOverlay>
  return <div className="fixed inset-0 z-50 flex justify-end">{children}</div>
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-1">{label}</div>
      {children}
    </div>
  )
}
