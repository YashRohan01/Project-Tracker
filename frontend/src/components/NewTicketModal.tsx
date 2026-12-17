import { useEffect, useRef, useState } from 'react'
import { useAppStore } from '../store/AppStore'
import { AssigneePicker } from './AssigneePicker'
import { MemberRadioList } from './MemberRadioList'
import { RadioList } from './RadioList'
import { ticketOption } from '../lib/ticketOption'
import { Skeleton, SkeletonRegion } from './Skeleton'
import { TicketPicker } from './TicketPicker'
import { LabelPicker } from './LabelPicker'
import { MarkdownEditor } from './MarkdownEditor'
import { typeMeta, priorityColor, tint, PriorityIcon, IssueTypeIcon } from './Badges'
import { formatBytes, readFileAsDataUrl } from '../lib/files'
import { IconCalendar } from './ActionIcons'
import { MainAreaOverlay } from './MainAreaOverlay'
import type { IssueType, Priority, Stage, Ticket } from '../types'

interface StagedFile {
  localId: string
  file: File
}

function FileIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
      <path d="M4 2.5h5l3 3V13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.2" />
      <path d="M9 2.5V6h3" stroke="currentColor" strokeWidth="1.2" />
    </svg>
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

function todayInputValue(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function toInputDate(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function RequiredMark() {
  return <span className="text-destructive-text">*</span>
}

function FieldError({ show, message }: { show: boolean; message: string }) {
  if (!show) return null
  return <p className="text-xs text-destructive-text mt-1">{message}</p>
}

function SectionLabel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <label className={`text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-1 block ${className}`}>{children}</label>
}

function Card({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="bg-canvas-surface border border-border-subtle rounded-md card-shadow p-4 sm:p-5 space-y-4">
      {title && <h4 className="text-sm font-semibold text-text-primary -mb-1">{title}</h4>}
      {children}
    </section>
  )
}

const ALL_TYPES: IssueType[] = ['epic', 'story', 'task', 'bug', 'release']

const STORY_POINT_OPTIONS = [1, 2, 3, 5, 8, 13, 21]

const DESCRIPTION_TEMPLATES: Partial<Record<IssueType, string>> = {
  story: '**As a** \n**I want** \n**So that** ',
  bug: '**Steps to reproduce**\n1. \n2. \n\n**Expected result**\n\n**Actual result**\n\n**Environment**\n',
  epic: '**Goal**\n\n**Scope**\n- \n\n**Out of scope**\n- ',
}


export function NewTicketModal({
  projectId,
  defaultStageId,
  stageOptions,
  onClose,
  restrictTypes,
  forcedStoryId,
  forcedEpicId,
  cloneFrom,
}: {
  projectId: string
  defaultStageId: string
  /** Forces the stage set (a story's or epic's own independent board). Omit to let the
   * modal pick the right stage set itself based on the chosen type (project stages for a
   * story, the chosen story's own stages for a task/bug, none for an epic/release). */
  stageOptions?: Stage[]
  onClose: () => void
  /** Limits the Issue type picker — used when creating inside a story's or epic's own board. */
  restrictTypes?: IssueType[]
  /** Pre-fills and hides the Story field — used when creating a task/bug from inside a story's own board. */
  forcedStoryId?: string
  /** Pre-fills and hides the Epic field — used when creating a story from inside an epic's own board. */
  forcedEpicId?: string
  /** Pre-fills every field from an existing ticket. */
  cloneFrom?: Ticket
}) {
  const { addTicket, addAttachment, addComment, stages, ensureBoardStages, tickets, users, getProject, currentUser } =
    useAppStore()
  const project = getProject(projectId)
  const epics = tickets.filter((t) => t.projectId === projectId && t.type === 'epic')
  const stories = tickets.filter((t) => t.projectId === projectId && t.type === 'story')
  const releases = tickets
    .filter((t) => t.projectId === projectId && t.type === 'release')
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
  const members = users.filter((u) => project?.memberIds.includes(u.id))

  const [type, setType] = useState<IssueType>(cloneFrom?.type ?? restrictTypes?.[0] ?? 'story')
  const [title, setTitle] = useState(cloneFrom ? `${cloneFrom.title} (copy)` : '')
  const [description, setDescription] = useState(cloneFrom?.description ?? '')
  const [priority, setPriority] = useState<Priority>(cloneFrom?.priority ?? 'Medium')
  const [stageId, setStageId] = useState(cloneFrom?.stageId ?? defaultStageId)
  const [epicId, setEpicId] = useState(forcedEpicId ?? cloneFrom?.epicId ?? '')
  const [storyId, setStoryId] = useState(forcedStoryId ?? cloneFrom?.storyId ?? '')
  const [parentId, setParentId] = useState(cloneFrom?.parentId ?? '')
  const [releaseId, setReleaseId] = useState(cloneFrom?.releaseId ?? '')
  // Whoever creates the ticket owns it by default.
  const [assignedToIds, setAssignedToIds] = useState<string[]>(
    cloneFrom ? cloneFrom.assignedToIds : [currentUser.id],
  )
  const [reportToId, setReportToId] = useState(cloneFrom?.reportToId ?? '')
  const [startDate, setStartDate] = useState(cloneFrom ? toInputDate(cloneFrom.startDate) || todayInputValue() : todayInputValue())
  const [dueDate, setDueDate] = useState(toInputDate(cloneFrom?.dueDate ?? null))
  const [linkedTicketIds, setLinkedTicketIds] = useState<string[]>(cloneFrom?.linkedTicketIds ?? [])
  const [labels, setLabels] = useState<string[]>(cloneFrom?.labels ?? [])
  const [commentText, setCommentText] = useState('')
  const [acceptanceCriteria, setAcceptanceCriteria] = useState('')
  const [storyPoints, setStoryPoints] = useState<number | null>(cloneFrom?.storyPoints ?? null)
  const [createAnother, setCreateAnother] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  const [touched, setTouched] = useState({ title: false, startDate: false, dueDate: false, story: false })
  const [stagedFiles, setStagedFiles] = useState<StagedFile[]>([])
  const [submitting, setSubmitting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const isRelease = type === 'release'
  const epicApplies = !isRelease && type !== 'epic'
  const storyApplies = type === 'task' || type === 'bug'
  // Inside a story's own board the epic isn't a free choice either — it's
  // whatever epic that story itself belongs to (kept in sync below).
  const showEpicField = epicApplies && !forcedEpicId && !forcedStoryId
  const showStoryField = storyApplies && !forcedStoryId
  const showReleaseField = type === 'epic'
  const showStageField = type === 'story' || type === 'task' || type === 'bug'
  const showStoryPoints = showStageField
  const showAcceptanceCriteria = type === 'story' || type === 'task' || type === 'bug' || type === 'epic'
  const descriptionTemplate = DESCRIPTION_TEMPLATES[type]
  const storyRequiredForStage = storyApplies && !forcedStoryId

  // Which independent stage set this ticket's Stage dropdown should read
  // from: a story sits on the project's own board (owner null), a task/bug on
  // its story's own board (owner = that story's id), and an epic/release
  // doesn't have one at all. `undefined` means "not decided yet" (no story
  // picked) — distinct from `null`, which specifically means project-level.
  const stageOwnerTicketId = stageOptions
    ? undefined // caller (a sub-board) already picked the exact set — nothing to derive
    : type === 'story'
      ? null
      : storyApplies
        ? forcedStoryId ?? (storyId || undefined)
        : undefined

  useEffect(() => {
    if (!stageOptions && storyApplies && !forcedStoryId && storyId) {
      ensureBoardStages(projectId, storyId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageOptions, storyApplies, forcedStoryId, storyId, projectId])

  // Picking a story fills in its epic automatically — a task/bug's epic is
  // just its story's epic, not an independent choice.
  useEffect(() => {
    if (!storyApplies || !storyId) return
    const story = stories.find((s) => s.id === storyId)
    if (story) setEpicId(story.epicId ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyApplies, storyId])

  // Picking an epic first narrows the Story field to that epic's own stories.
  const storyOptions = epicId ? stories.filter((s) => s.epicId === epicId) : stories

  const effectiveStageOptions =
    stageOptions ??
    (showStageField && stageOwnerTicketId !== undefined
      ? stages
          .filter((s) => s.projectId === projectId && s.ownerTicketId === stageOwnerTicketId)
          .sort((a, b) => a.order - b.order)
      : [])
  const projectLevelStages = stages.filter((s) => s.projectId === projectId && !s.ownerTicketId).sort((a, b) => a.order - b.order)

  useEffect(() => {
    if (!showStageField) return
    if (effectiveStageOptions.length === 0) return
    if (!effectiveStageOptions.some((s) => s.id === stageId)) {
      setStageId(effectiveStageOptions[0].id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showStageField, effectiveStageOptions.map((s) => s.id).join(',')])

  function handleFilesSelected(fileList: FileList | null) {
    if (!fileList) return
    const additions = Array.from(fileList).map((file) => ({
      localId: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
      file,
    }))
    setStagedFiles((prev) => [...prev, ...additions])
  }

  function removeStagedFile(localId: string) {
    setStagedFiles((prev) => prev.filter((f) => f.localId !== localId))
  }

  function markTouched(field: keyof typeof touched) {
    setTouched((prev) => ({ ...prev, [field]: true }))
  }

  const toggleAssignee = (userId: string) => {
    setAssignedToIds((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]))
  }

  const toggleLinkedTicket = (ticketId: string) => {
    setLinkedTicketIds((prev) => (prev.includes(ticketId) ? prev.filter((id) => id !== ticketId) : [...prev, ticketId]))
  }

  const projectTickets = tickets.filter((t) => t.projectId === projectId)
  const labelSuggestions = Array.from(new Set(projectTickets.flatMap((t) => t.labels))).sort()

  const dueBeforeStart = !!startDate && !!dueDate && dueDate < startDate

  const canSubmit =
    !!title.trim() &&
    !!startDate &&
    !!dueDate &&
    !dueBeforeStart &&
    !submitting &&
    (!storyRequiredForStage || !!storyId) &&
    (!showStageField || !!stageId)

  const submit = async () => {
    if (!canSubmit) return
    setSubmitting(true)
    try {
      const created = await addTicket({
        projectId,
        // Epics and releases don't sit on any board — the stage is required by
        // the data model but never shown or used for them, so default to the
        // project's first one.
        stageId: showStageField ? stageId : projectLevelStages[0]?.id ?? stageId,
        type,
        title: title.trim(),
        description: [
          description.trim(),
          showAcceptanceCriteria && acceptanceCriteria.trim()
            ? `**Acceptance criteria**\n${acceptanceCriteria.trim()}`
            : '',
        ]
          .filter(Boolean)
          .join('\n\n'),
        priority,
        startDate: startDate ? new Date(startDate).toISOString() : null,
        dueDate: dueDate ? new Date(dueDate).toISOString() : null,
        reporterId: currentUser.id,
        assignedToIds: isRelease ? [] : assignedToIds,
        reportToId: reportToId || null,
        epicId: epicApplies ? epicId || null : null,
        storyId: storyApplies ? storyId || null : null,
        parentId: !isRelease ? parentId || null : null,
        releaseId: showReleaseField ? releaseId || null : null,
        linkedTicketIds: isRelease ? [] : linkedTicketIds,
        storyPoints: showStoryPoints ? storyPoints : null,
        labels: isRelease ? [] : labels,
      })
      for (const staged of stagedFiles) {
        const dataUrl = await readFileAsDataUrl(staged.file)
        addAttachment(created.id, { name: staged.file.name, sizeBytes: staged.file.size, dataUrl })
      }
      if (isRelease && commentText.trim()) {
        addComment(created.id, commentText.trim(), 'text')
      }
      if (createAnother) {
        setTitle('')
        setDescription('')
        setAcceptanceCriteria('')
        setStoryPoints(null)
        setLabels([])
        setLinkedTicketIds([])
        setCommentText('')
        setStagedFiles([])
        setTouched({ title: false, startDate: false, dueDate: false, story: false })
        titleRef.current?.focus()
      } else {
        onClose()
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to create ticket.')
    } finally {
      setSubmitting(false)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !title.trim() && !description.trim() && !acceptanceCriteria.trim()) onClose()
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        submit()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const typeButtons = (
    <div className="flex flex-wrap gap-1.5">
      {(restrictTypes ?? ALL_TYPES).map((t) => {
        const color = typeMeta[t].color
        const selected = type === t
        return (
          <button
            key={t}
            onClick={() => setType(t)}
            style={
              selected
                ? { background: color, borderColor: color, color: 'var(--color-on-brand)' }
                : { borderColor: color, background: tint(color, 6), color }
            }
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-sm font-medium capitalize border-2 shrink-0 transition-colors ${
              selected ? 'shadow-sm' : ''
            }`}
          >
            <IssueTypeIcon type={t} size={14} color={selected ? 'var(--color-on-brand)' : undefined} />
            {t}
          </button>
        )
      })}
    </div>
  )

  return (
    <MainAreaOverlay className="bg-canvas-base flex flex-col">
      <div className="flex items-center justify-between gap-3 px-4 sm:px-8 py-3 bg-canvas-surface border-b border-border-subtle shrink-0">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-text-primary">
            {cloneFrom ? `Clone ${cloneFrom.key}` : 'Create ticket'}
          </h3>
          {project && (
            <p className="text-xs text-text-subtle truncate">
              in <span className="font-medium text-text-secondary">{project.name}</span>
              <span className="font-mono ml-1.5">{project.key}</span>
            </p>
          )}
        </div>
        <button onClick={onClose} title="Close" className="w-8 h-8 grid place-items-center rounded hover:bg-canvas-sunken text-text-secondary">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
          <div className="space-y-5 min-w-0">
            {(forcedStoryId || forcedEpicId) && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs bg-canvas-surface border border-border-subtle rounded-md px-3 py-2">
                {forcedStoryId && (
                  <div>
                    <span className="text-text-subtle mr-1.5">Story</span>
                    <span className="font-medium text-text-primary">{stories.find((s) => s.id === forcedStoryId)?.title ?? '—'}</span>
                  </div>
                )}
                {forcedStoryId && epicId && (
                  <div>
                    <span className="text-text-subtle mr-1.5">Epic</span>
                    <span className="font-medium text-text-primary">{epics.find((e) => e.id === epicId)?.title ?? '—'}</span>
                  </div>
                )}
                {forcedEpicId && (
                  <div>
                    <span className="text-text-subtle mr-1.5">Epic</span>
                    <span className="font-medium text-text-primary">{epics.find((e) => e.id === forcedEpicId)?.title ?? '—'}</span>
                  </div>
                )}
              </div>
            )}

            <Card>
              <div>
                <SectionLabel>Issue type</SectionLabel>
                {typeButtons}
              </div>
              <div>
                <SectionLabel>
                  Title <RequiredMark />
                </SectionLabel>
                <input
                  ref={titleRef}
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onBlur={() => markTouched('title')}
                  placeholder="What needs to be done?"
                  className="w-full h-11 text-base font-medium border border-border-subtle rounded-md px-4 focus:border-focus-ring focus:outline-none"
                />
                <FieldError show={touched.title && !title.trim()} message="Title is required." />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <SectionLabel className="mb-0">Description</SectionLabel>
                  {descriptionTemplate && (
                    <button
                      type="button"
                      onClick={() =>
                        setDescription((d) => (d.trim() ? `${d.trimEnd()}\n\n${descriptionTemplate}` : descriptionTemplate))
                      }
                      className="text-xs font-medium text-brand hover:underline"
                    >
                      Insert {type} template
                    </button>
                  )}
                </div>
                <MarkdownEditor
                  value={description}
                  onChange={setDescription}
                  rows={8}
                  placeholder="Add context, background, links, screenshots…"
                />
              </div>
            </Card>

            {showAcceptanceCriteria && (
              <Card>
                <div>
                  <SectionLabel>Acceptance criteria</SectionLabel>
                  <p className="text-xs text-text-subtle mb-2">One condition per line. Added to the end of the description.</p>
                  <MarkdownEditor
                    value={acceptanceCriteria}
                    onChange={setAcceptanceCriteria}
                    rows={4}
                    placeholder={'- Given …, when …, then …\n- '}
                  />
                </div>
              </Card>
            )}

            {isRelease && (
              <Card>
                <div>
                  <SectionLabel>Release notes</SectionLabel>
                  <textarea
                    rows={4}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Add an optional note…"
                    className="w-full text-sm border border-border-subtle rounded-md px-3 py-2 focus:border-focus-ring focus:outline-none"
                  />
                </div>
              </Card>
            )}

            <Card>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <SectionLabel className="mb-0">Attachments ({stagedFiles.length})</SectionLabel>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      handleFilesSelected(e.target.files)
                      e.target.value = ''
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    handleFilesSelected(e.dataTransfer.files)
                  }}
                  className="w-full flex flex-col items-center justify-center gap-1 border-2 border-dashed border-border-subtle rounded-md py-5 text-sm text-text-subtle hover:border-brand hover:text-brand transition-colors"
                >
                  <CloudIcon />
                  <span>
                    Drop files here or <span className="font-medium text-brand">browse</span>
                  </span>
                </button>
                {stagedFiles.length > 0 && (
                  <div className="mt-3 border border-border-subtle rounded-md divide-y divide-border-subtle">
                    {stagedFiles.map((f) => (
                      <div key={f.localId} className="flex items-center gap-2 px-2.5 py-2 text-sm">
                        <span className="w-7 h-7 rounded bg-canvas-sunken grid place-items-center shrink-0 text-text-subtle">
                          <FileIcon />
                        </span>
                        <span className="truncate flex-1 text-text-primary" title={f.file.name}>
                          {f.file.name}
                        </span>
                        <span className="text-xs text-text-subtle shrink-0">{formatBytes(f.file.size)}</span>
                        <button
                          onClick={() => removeStagedFile(f.localId)}
                          className="text-text-subtle hover:text-destructive-text shrink-0"
                          title="Remove"
                        >
                          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                            <path d="M3 4h10M6.5 4V3a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v1M6 7v5M10 7v5M4.5 4l.6 8.5a1 1 0 0 0 1 .93h3.8a1 1 0 0 0 1-.93L11.5 4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                          </svg>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </div>

          <div className="space-y-5 min-w-0">
            <Card title="Details">
              {!isRelease && (
                <div>
                  <SectionLabel>Priority</SectionLabel>
                  <div className="flex flex-wrap gap-2">
                    {(['Low', 'Medium', 'High'] as Priority[]).map((p) => {
                      const color = priorityColor[p]
                      const selected = priority === p
                      return (
                        <label key={p} className="cursor-pointer">
                          <input
                            type="radio"
                            name="priority"
                            value={p}
                            checked={selected}
                            onChange={() => setPriority(p)}
                            className="sr-only peer"
                          />
                          <span
                            style={{
                              borderColor: color,
                              background: `${color}${selected ? '1f' : '0d'}`,
                              color,
                            }}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-focus-ring ${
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
                </div>
              )}
              {showStoryField && (
                <div>
                  <SectionLabel>
                    Story <RequiredMark />
                  </SectionLabel>
                  <RadioList
                    name="story"
                    searchable
                    searchPlaceholder="Search stories…"
                    emptyMessage="No stories yet."
                    value={storyId}
                    onChange={(v) => {
                      setStoryId(v)
                      markTouched('story')
                    }}
                    options={storyOptions.map(ticketOption)}
                  />
                  <FieldError show={touched.story && !storyId} message="A task or bug needs a story — that's whose board it lives on." />
                </div>
              )}
              {showStageField && (
                <div>
                  <SectionLabel>Stage</SectionLabel>
                  {effectiveStageOptions.length === 0 ? (
                    storyApplies && !storyId ? (
                      <div className="w-full h-9 text-sm border border-dashed border-border-bold rounded-full px-3.5 flex items-center text-text-subtle">
                        Pick a story first
                      </div>
                    ) : (
                      <SkeletonRegion label="Loading stages">
                        <Skeleton className="h-9 w-full rounded-full" />
                      </SkeletonRegion>
                    )
                  ) : (
                    <RadioList
                      name="stage"
                      value={stageId}
                      onChange={setStageId}
                      options={effectiveStageOptions.map((s) => ({ value: s.id, label: s.name }))}
                    />
                  )}
                </div>
              )}
              {showEpicField && (
                <div>
                  <SectionLabel>Epic</SectionLabel>
                  <RadioList
                    name="epic"
                    allowNone
                    searchable
                    searchPlaceholder="Search epics…"
                    value={epicId}
                    onChange={(next) => {
                      setEpicId(next)
                      // Switching epics invalidates a previously-chosen story from a different epic.
                      if (storyApplies && next && storyId) {
                        const story = stories.find((s) => s.id === storyId)
                        if (story && story.epicId !== next) setStoryId('')
                      }
                    }}
                    options={epics.map(ticketOption)}
                  />
                </div>
              )}
              {showReleaseField && (
                <div>
                  <SectionLabel>Release</SectionLabel>
                  <RadioList
                    name="release"
                    allowNone
                    value={releaseId}
                    onChange={setReleaseId}
                    options={releases.map((r) => ({ value: r.id, label: r.title }))}
                  />
                </div>
              )}
              {!isRelease && !forcedStoryId && !forcedEpicId && (
                <div>
                  <SectionLabel>Parent task</SectionLabel>
                  <RadioList
                    name="parentTask"
                    allowNone
                    searchable
                    searchPlaceholder="Search tickets…"
                    value={parentId}
                    onChange={setParentId}
                    options={projectTickets.map((t) => ({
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
                </div>
              )}
              {showStoryPoints && (
                <div>
                  <SectionLabel>Story points</SectionLabel>
                  <div className="flex flex-wrap gap-1.5">
                    {STORY_POINT_OPTIONS.map((pts) => {
                      const selected = storyPoints === pts
                      return (
                        <button
                          key={pts}
                          type="button"
                          onClick={() => setStoryPoints(selected ? null : pts)}
                          className={`w-9 h-8 rounded-md text-sm font-medium border transition-colors ${
                            selected
                              ? 'bg-brand text-on-brand border-brand'
                              : 'border-border-subtle text-text-primary hover:bg-canvas-base'
                          }`}
                        >
                          {pts}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </Card>

            <Card title="Dates">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <SectionLabel>
                    Start <RequiredMark />
                  </SectionLabel>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle pointer-events-none">
                      <IconCalendar />
                    </span>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      onBlur={() => markTouched('startDate')}
                      className="w-full h-9 text-sm border border-border-subtle rounded-full pl-8 pr-2"
                    />
                  </div>
                  <FieldError show={touched.startDate && !startDate} message="Start date is required." />
                </div>
                <div>
                  <SectionLabel>
                    Due <RequiredMark />
                  </SectionLabel>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle pointer-events-none">
                      <IconCalendar />
                    </span>
                    <input
                      type="date"
                      value={dueDate}
                      min={startDate || undefined}
                      onChange={(e) => setDueDate(e.target.value)}
                      onBlur={() => markTouched('dueDate')}
                      className="w-full h-9 text-sm border border-border-subtle rounded-full pl-8 pr-2"
                    />
                  </div>
                  <FieldError show={touched.dueDate && !dueDate} message="Due date is required." />
                </div>
              </div>
              <FieldError show={dueBeforeStart} message="Due date can't be before the start date." />
            </Card>

            <Card title="People">
              {!isRelease && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <SectionLabel className="mb-0">Assigned to ({assignedToIds.length})</SectionLabel>
                    {!assignedToIds.includes(currentUser.id) && (
                      <button
                        type="button"
                        onClick={() => toggleAssignee(currentUser.id)}
                        className="text-xs font-medium text-brand hover:underline"
                      >
                        Assign to me
                      </button>
                    )}
                  </div>
                  <AssigneePicker members={members} selectedIds={assignedToIds} onToggle={toggleAssignee} />
                </div>
              )}
              <div>
                <SectionLabel>Report to</SectionLabel>
                <MemberRadioList name="reportTo" members={members} value={reportToId} onChange={setReportToId} />
              </div>
            </Card>

            {!isRelease && (
              <Card title="Organise">
                <div>
                  <SectionLabel>Labels</SectionLabel>
                  <LabelPicker labels={labels} suggestions={labelSuggestions} onChange={setLabels} />
                </div>
                <div>
                  <SectionLabel>Linked issues ({linkedTicketIds.length})</SectionLabel>
                  <TicketPicker candidates={projectTickets} selectedIds={linkedTicketIds} onToggle={toggleLinkedTicket} />
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 px-4 sm:px-8 py-3 bg-canvas-surface border-t border-border-subtle shrink-0">
        <label className="flex items-center gap-2 text-sm text-text-secondary cursor-pointer select-none">
          <input
            type="checkbox"
            checked={createAnother}
            onChange={(e) => setCreateAnother(e.target.checked)}
            className="accent-brand"
          />
          Create another
          <span className="hidden sm:inline text-xs text-text-subtle ml-2">⌘/Ctrl + Enter to create</span>
        </label>
        <div className="flex gap-2">
          <button
            onClick={onClose}
            className="text-sm font-medium text-destructive-text border-2 border-destructive-text rounded-full px-4 py-1 hover:bg-destructive-bg transition-colors"
          >
            Cancel
          </button>
          <button
            disabled={!canSubmit}
            onClick={submit}
            className="text-sm font-medium bg-brand text-on-brand border-2 border-transparent rounded-full px-4 py-1 disabled:opacity-40 hover:bg-brand-hover"
          >
            {submitting ? 'Creating…' : 'Create ticket'}
          </button>
        </div>
      </div>
    </MainAreaOverlay>
  )
}
