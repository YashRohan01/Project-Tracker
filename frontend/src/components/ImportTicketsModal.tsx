import { useMemo, useRef, useState } from 'react'
import { useAppStore } from '../store/AppStore'
import { IssueTypeBadge } from './Badges'
import { downloadCsv, readSpreadsheet, type ParsedSheet } from '../lib/spreadsheet'
import type { IssueType, Priority, Stage, Ticket, User } from '../types'

type FieldKey =
  | 'title'
  | 'type'
  | 'description'
  | 'acceptanceCriteria'
  | 'priority'
  | 'stage'
  | 'assignees'
  | 'reportTo'
  | 'startDate'
  | 'dueDate'
  | 'storyPoints'
  | 'labels'
  | 'epic'
  | 'story'
  | 'parent'

interface FieldDef {
  key: FieldKey
  label: string
  hint: string
  required?: boolean
  aliases: string[]
}

const FIELDS: FieldDef[] = [
  { key: 'title', label: 'Title', hint: 'Short summary of the ticket', required: true, aliases: ['title', 'summary', 'name', 'subject', 'ticket', 'issue', 'tickettitle'] },
  { key: 'type', label: 'Issue type', hint: 'epic, story, task, bug or release', aliases: ['type', 'issuetype', 'tickettype', 'kind', 'category'] },
  { key: 'description', label: 'Description', hint: 'Markdown supported', aliases: ['description', 'details', 'body', 'desc'] },
  { key: 'acceptanceCriteria', label: 'Acceptance criteria', hint: 'Added to the end of the description', aliases: ['acceptancecriteria', 'ac', 'criteria'] },
  { key: 'priority', label: 'Priority', hint: 'Low, Medium or High', aliases: ['priority', 'severity'] },
  { key: 'stage', label: 'Stage', hint: 'Board column name, e.g. To Do', aliases: ['stage', 'status', 'column', 'state'] },
  { key: 'assignees', label: 'Assigned to', hint: 'Emails or names, comma separated', aliases: ['assignee', 'assignees', 'assignedto', 'owner', 'owners'] },
  { key: 'reportTo', label: 'Report to', hint: 'Email or name', aliases: ['reportto', 'reportsto', 'reporter', 'manager', 'lead'] },
  { key: 'startDate', label: 'Start date', hint: 'Date', aliases: ['start', 'startdate', 'startson', 'begin'] },
  { key: 'dueDate', label: 'Due date', hint: 'Date', aliases: ['due', 'duedate', 'deadline', 'enddate', 'end', 'targetdate'] },
  { key: 'storyPoints', label: 'Story points', hint: 'Whole number', aliases: ['storypoints', 'points', 'sp', 'estimate', 'estimation'] },
  { key: 'labels', label: 'Labels', hint: 'Comma separated', aliases: ['labels', 'label', 'tags', 'tag'] },
  { key: 'epic', label: 'Epic', hint: 'Epic key or title (can be an epic in this file)', aliases: ['epic', 'epickey', 'epictitle', 'epicname'] },
  { key: 'story', label: 'Story', hint: 'Story key or title — required for tasks and bugs', aliases: ['story', 'storykey', 'storytitle', 'parentstory'] },
  { key: 'parent', label: 'Parent task', hint: 'Ticket key or title', aliases: ['parent', 'parenttask', 'parentkey', 'parentticket'] },
]

const TYPE_ALIASES: Record<string, IssueType> = {
  epic: 'epic',
  story: 'story',
  userstory: 'story',
  feature: 'story',
  task: 'task',
  subtask: 'task',
  todo: 'task',
  bug: 'bug',
  defect: 'bug',
  issue: 'bug',
  release: 'release',
  version: 'release',
}

const PRIORITY_ALIASES: Record<string, Priority> = {
  low: 'Low',
  lowest: 'Low',
  minor: 'Low',
  trivial: 'Low',
  medium: 'Medium',
  normal: 'Medium',
  moderate: 'Medium',
  high: 'High',
  highest: 'High',
  critical: 'High',
  urgent: 'High',
  blocker: 'High',
  major: 'High',
}

const TYPE_ORDER: Record<IssueType, number> = { epic: 0, release: 0, story: 1, task: 2, bug: 2 }

type DateFormat = 'dmy' | 'mdy'
type Step = 'upload' | 'map' | 'preview' | 'importing' | 'done'

interface Ref {
  id?: string
  importTitle?: string
  label: string
}

interface PlannedRow {
  rowNumber: number
  type: IssueType
  title: string
  description: string
  priority: Priority
  stageName: string
  assignedToIds: string[]
  reportToId: string | null
  startDate: string | null
  dueDate: string | null
  storyPoints: number | null
  labels: string[]
  epic: Ref | null
  story: Ref | null
  parent: Ref | null
  errors: string[]
  warnings: string[]
}

interface ImportResult {
  rowNumber: number
  title: string
  ticket?: Ticket
  error?: string
}

const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '')
const splitList = (v: string) =>
  v
    .split(/[,;\n]/)
    .map((x) => x.trim())
    .filter(Boolean)

function guessMapping(headers: string[]): (FieldKey | '')[] {
  const used = new Set<FieldKey>()
  return headers.map((h) => {
    const n = norm(h)
    const match = FIELDS.find((f) => !used.has(f.key) && f.aliases.includes(n))
    if (!match) return ''
    used.add(match.key)
    return match.key
  })
}

function parseDate(raw: string, format: DateFormat): { value: string | null; invalid: boolean } {
  const v = raw.trim()
  if (!v) return { value: null, invalid: false }
  let y: number, m: number, d: number
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(v)
  const slashed = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(v)
  if (iso) {
    ;[y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
  } else if (slashed) {
    const a = Number(slashed[1])
    const b = Number(slashed[2])
    y = Number(slashed[3])
    if (y < 100) y += 2000
    ;[d, m] = format === 'dmy' ? [a, b] : [b, a]
  } else {
    const t = Date.parse(v)
    if (Number.isNaN(t)) return { value: null, invalid: true }
    const dt = new Date(t)
    ;[y, m, d] = [dt.getFullYear(), dt.getMonth() + 1, dt.getDate()]
  }
  const check = new Date(Date.UTC(y, m - 1, d))
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    return { value: null, invalid: true }
  }
  return { value: check.toISOString(), invalid: false }
}

function findUser(users: User[], raw: string): User | undefined {
  const v = raw.trim().toLowerCase()
  return (
    users.find((u) => u.email.toLowerCase() === v) ??
    users.find((u) => u.name.toLowerCase() === v) ??
    users.find((u) => u.publicUrl.toLowerCase() === v)
  )
}

export function ImportTicketsModal({
  projectId,
  onClose,
  defaultStoryId,
  defaultEpicId,
}: {
  projectId: string
  onClose: () => void
  /** Used for tasks/bugs whose Story column is empty — e.g. importing from inside a story's board. */
  defaultStoryId?: string
  /** Used for rows whose Epic column is empty. */
  defaultEpicId?: string
}) {
  const { tickets, users, stages, getProject, currentUser, addTicket, ensureBoardStages, refreshTimeline } =
    useAppStore()
  const project = getProject(projectId)
  const members = users.filter((u) => project?.memberIds.includes(u.id))
  const projectTickets = tickets.filter((t) => t.projectId === projectId)
  const projectStages = stages
    .filter((s) => s.projectId === projectId && !s.ownerTicketId)
    .sort((a, b) => a.order - b.order)

  const [step, setStep] = useState<Step>('upload')
  const [fileName, setFileName] = useState('')
  const [sheet, setSheet] = useState<ParsedSheet | null>(null)
  const [mapping, setMapping] = useState<(FieldKey | '')[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [defaultType, setDefaultType] = useState<IssueType>(defaultStoryId ? 'task' : 'story')
  const [defaultPriority, setDefaultPriority] = useState<Priority>('Medium')
  const [defaultStageName, setDefaultStageName] = useState(projectStages[0]?.name ?? '')
  const [dateFormat, setDateFormat] = useState<DateFormat>('dmy')
  const [progress, setProgress] = useState(0)
  const [results, setResults] = useState<ImportResult[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  async function handleFile(file: File | undefined) {
    if (!file) return
    setLoadError(null)
    try {
      const parsed = await readSpreadsheet(file)
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setLoadError('The file has no data rows. The first row must be the column headers.')
        return
      }
      setFileName(file.name)
      setSheet(parsed)
      setMapping(guessMapping(parsed.headers))
      setStep('map')
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not read the file.')
    }
  }

  function downloadTemplate() {
    downloadCsv(`${project?.key ?? 'tickets'}-import-template.csv`, [
      FIELDS.map((f) => f.label),
      ['Checkout revamp', 'epic', 'Rebuild the checkout flow', '', 'High', '', '', currentUser.email, '', '', '', 'checkout', '', '', ''],
      ['Guest checkout', 'story', 'As a guest I want to pay without signing up', '- Guest can pay by card', 'Medium', projectStages[0]?.name ?? 'To Do', currentUser.email, '', '01/10/2026', '15/10/2026', '5', 'checkout, ux', 'Checkout revamp', '', ''],
      ['Add card form', 'task', '', '', 'Medium', '', currentUser.email, '', '', '', '2', '', '', 'Guest checkout', ''],
    ])
  }

  const fieldToColumn = useMemo(() => {
    const map = new Map<FieldKey, number>()
    mapping.forEach((f, i) => {
      if (f) map.set(f, i)
    })
    return map
  }, [mapping])

  const planned = useMemo<PlannedRow[]>(() => {
    if (!sheet) return []
    const get = (row: string[], key: FieldKey) => {
      const col = fieldToColumn.get(key)
      return col === undefined ? '' : (row[col] ?? '').trim()
    }

    const draft = sheet.rows.map((row, i) => {
      const errors: string[] = []
      const warnings: string[] = []

      const title = get(row, 'title')
      if (!title) errors.push('Title is empty')
      else if (title.length > 255) errors.push('Title is longer than 255 characters')

      const rawType = get(row, 'type')
      let type = defaultType
      if (rawType) {
        const t = TYPE_ALIASES[norm(rawType)]
        if (t) type = t
        else errors.push(`Unknown issue type "${rawType}"`)
      }

      const rawPriority = get(row, 'priority')
      let priority = defaultPriority
      if (rawPriority) {
        const p = PRIORITY_ALIASES[norm(rawPriority)]
        if (p) priority = p
        else warnings.push(`Unknown priority "${rawPriority}", using ${defaultPriority}`)
      }

      const description = get(row, 'description')
      const ac = get(row, 'acceptanceCriteria')
      const fullDescription = [description, ac ? `**Acceptance criteria**\n${ac}` : ''].filter(Boolean).join('\n\n')

      let assignedToIds: string[] = []
      if (type !== 'release') {
        for (const name of splitList(get(row, 'assignees'))) {
          const u = findUser(members, name)
          if (!u) warnings.push(`"${name}" isn't a member of this project, skipped`)
          else if (!assignedToIds.includes(u.id)) assignedToIds.push(u.id)
        }
        // No assignee given: the importer owns the ticket, same as creating one by hand.
        if (assignedToIds.length === 0) assignedToIds = [currentUser.id]
      }

      let reportToId: string | null = null
      const rawReportTo = get(row, 'reportTo')
      if (rawReportTo) {
        const u = findUser(members, rawReportTo)
        if (u) reportToId = u.id
        else warnings.push(`"${rawReportTo}" isn't a member of this project, report-to left empty`)
      }

      const start = parseDate(get(row, 'startDate'), dateFormat)
      const due = parseDate(get(row, 'dueDate'), dateFormat)
      if (start.invalid) errors.push(`Invalid start date "${get(row, 'startDate')}"`)
      if (due.invalid) errors.push(`Invalid due date "${get(row, 'dueDate')}"`)
      if (start.value && due.value && due.value < start.value) errors.push('Due date is before start date')

      let storyPoints: number | null = null
      const rawPoints = get(row, 'storyPoints')
      if (rawPoints) {
        const n = Number(rawPoints)
        if (Number.isInteger(n) && n >= 0) storyPoints = n
        else warnings.push(`Story points "${rawPoints}" isn't a whole number, left empty`)
      }

      return {
        rowNumber: i + 2,
        type,
        title,
        description: fullDescription,
        priority,
        stageName: get(row, 'stage'),
        assignedToIds,
        reportToId,
        startDate: start.value,
        dueDate: due.value,
        storyPoints,
        labels: type === 'release' ? [] : splitList(get(row, 'labels')),
        epicRaw: get(row, 'epic'),
        storyRaw: get(row, 'story'),
        parentRaw: get(row, 'parent'),
        errors,
        warnings,
      }
    })

    const importTitles = (type: IssueType) =>
      new Set(draft.filter((d) => d.type === type && d.errors.length === 0).map((d) => d.title.toLowerCase()))
    const importEpics = importTitles('epic')
    const importStories = importTitles('story')
    const importAny = new Set(draft.filter((d) => d.errors.length === 0).map((d) => d.title.toLowerCase()))

    const resolve = (raw: string, pool: Ticket[], importPool: Set<string>): Ref | null | undefined => {
      if (!raw) return null
      const v = raw.toLowerCase()
      const existing = pool.find((t) => t.key.toLowerCase() === v) ?? pool.find((t) => t.title.toLowerCase() === v)
      if (existing) return { id: existing.id, label: `${existing.key} · ${existing.title}` }
      if (importPool.has(v)) return { importTitle: v, label: `${raw} (from this file)` }
      return undefined
    }
    const existingEpics = projectTickets.filter((t) => t.type === 'epic')
    const existingStories = projectTickets.filter((t) => t.type === 'story')
    const defaultStory = defaultStoryId ? existingStories.find((s) => s.id === defaultStoryId) : undefined
    const defaultEpic = defaultEpicId ? existingEpics.find((e) => e.id === defaultEpicId) : undefined

    return draft.map(({ epicRaw, storyRaw, parentRaw, ...d }) => {
      let epic: Ref | null = null
      let story: Ref | null = null
      let parent: Ref | null = null

      if (d.type !== 'epic' && d.type !== 'release') {
        const r = resolve(epicRaw, existingEpics, importEpics)
        if (r === undefined) d.warnings.push(`Epic "${epicRaw}" not found, left empty`)
        else epic = r ?? (defaultEpic ? { id: defaultEpic.id, label: defaultEpic.title } : null)
      }
      if (d.type === 'task' || d.type === 'bug') {
        const r = resolve(storyRaw, existingStories, importStories)
        if (r === undefined) d.errors.push(`Story "${storyRaw}" not found`)
        else story = r ?? (defaultStory ? { id: defaultStory.id, label: defaultStory.title } : null)
        if (!story && r !== undefined) d.errors.push('Tasks and bugs need a story')
      }
      if (d.type !== 'release') {
        const r = resolve(parentRaw, projectTickets, importAny)
        if (r === undefined) d.warnings.push(`Parent "${parentRaw}" not found, left empty`)
        else parent = r
      }
      if (d.type === 'story' && d.stageName && !projectStages.some((s) => s.name.toLowerCase() === d.stageName.toLowerCase())) {
        d.warnings.push(`Stage "${d.stageName}" not found, using ${defaultStageName || 'first stage'}`)
      }
      return { ...d, epic, story, parent }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, fieldToColumn, defaultType, defaultPriority, defaultStageName, dateFormat, tickets, users, stages])

  const validRows = planned.filter((r) => r.errors.length === 0)
  const errorRows = planned.length - validRows.length
  const warningRows = validRows.filter((r) => r.warnings.length > 0).length
  const titleMapped = fieldToColumn.has('title')

  async function runImport() {
    setStep('importing')
    setProgress(0)
    const out: ImportResult[] = []
    const createdByTitle = new Map<string, Ticket>()
    const boardStageCache = new Map<string, Stage[]>()
    const ordered = [...validRows].sort((a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || a.rowNumber - b.rowNumber)

    const refId = (ref: Ref | null, type?: IssueType) => {
      if (!ref) return null
      if (ref.id) return ref.id
      const created = createdByTitle.get(`${type ?? '*'}:${ref.importTitle}`) ?? createdByTitle.get(`*:${ref.importTitle}`)
      return created?.id ?? null
    }
    const matchStage = (list: Stage[], name: string, fallback: string) =>
      list.find((s) => s.name.toLowerCase() === name.toLowerCase()) ??
      list.find((s) => s.name.toLowerCase() === fallback.toLowerCase()) ??
      list[0]

    for (const row of ordered) {
      try {
        const storyId = row.type === 'task' || row.type === 'bug' ? refId(row.story, 'story') : null
        if ((row.type === 'task' || row.type === 'bug') && !storyId) throw new Error('Its story could not be created')

        let epicId = row.type === 'epic' || row.type === 'release' ? null : refId(row.epic, 'epic')
        if (storyId && !epicId) {
          const story = tickets.find((t) => t.id === storyId) ?? [...createdByTitle.values()].find((t) => t.id === storyId)
          epicId = story?.epicId ?? null
        }

        let stage: Stage | undefined
        if (storyId) {
          let list = boardStageCache.get(storyId)
          if (!list) {
            list = (await ensureBoardStages(projectId, storyId)).sort((a, b) => a.order - b.order)
            boardStageCache.set(storyId, list)
          }
          stage = matchStage(list, row.stageName, defaultStageName)
        } else if (row.type === 'story') {
          stage = matchStage(projectStages, row.stageName, defaultStageName)
        } else {
          stage = projectStages[0]
        }
        if (!stage) throw new Error('No board stage available')

        const created = await addTicket(
          {
            projectId,
            stageId: stage.id,
            type: row.type,
            title: row.title,
            description: row.description,
            priority: row.priority,
            startDate: row.startDate,
            dueDate: row.dueDate,
            reporterId: currentUser.id,
            assignedToIds: row.assignedToIds,
            reportToId: row.reportToId,
            epicId,
            storyId,
            parentId: refId(row.parent),
            releaseId: null,
            linkedTicketIds: [],
            storyPoints: row.type === 'epic' || row.type === 'release' ? null : row.storyPoints,
            labels: row.labels,
          },
          { skipTimelineRefresh: true },
        )
        const key = row.title.toLowerCase()
        createdByTitle.set(`${row.type}:${key}`, created)
        if (!createdByTitle.has(`*:${key}`)) createdByTitle.set(`*:${key}`, created)
        out.push({ rowNumber: row.rowNumber, title: row.title, ticket: created })
      } catch (err) {
        out.push({ rowNumber: row.rowNumber, title: row.title, error: err instanceof Error ? err.message : 'Failed' })
      }
      setProgress(out.length)
    }

    await refreshTimeline()
    setResults(out.sort((a, b) => a.rowNumber - b.rowNumber))
    setStep('done')
  }

  const succeeded = results.filter((r) => r.ticket).length
  const failed = results.filter((r) => r.error)

  const stepLabels: { key: Step; label: string }[] = [
    { key: 'upload', label: 'Upload' },
    { key: 'map', label: 'Map columns' },
    { key: 'preview', label: 'Review' },
    { key: 'done', label: 'Import' },
  ]
  const stepIndex = step === 'importing' ? 3 : stepLabels.findIndex((s) => s.key === step)

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-overlay px-4">
      <div className="w-full max-w-5xl bg-canvas-surface rounded-md flyout-shadow flex flex-col h-[88vh]">
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-border-subtle shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-text-primary">Import tickets</h3>
            <p className="text-xs text-text-subtle truncate">
              {project?.name} {fileName && <>· {fileName}</>}
            </p>
          </div>
          <ol className="hidden md:flex items-center gap-2 text-xs">
            {stepLabels.map((s, i) => (
              <li key={s.key} className="flex items-center gap-2">
                <span
                  className={`w-5 h-5 rounded-full grid place-items-center font-semibold ${
                    i < stepIndex ? 'bg-status-done-bg text-status-done-text' : i === stepIndex ? 'bg-brand text-on-brand' : 'bg-canvas-sunken text-text-subtle'
                  }`}
                >
                  {i < stepIndex ? '✓' : i + 1}
                </span>
                <span className={i === stepIndex ? 'text-text-primary font-medium' : 'text-text-subtle'}>{s.label}</span>
                {i < stepLabels.length - 1 && <span className="w-6 h-px bg-border-subtle" />}
              </li>
            ))}
          </ol>
          <button
            onClick={onClose}
            disabled={step === 'importing'}
            className="w-8 h-8 grid place-items-center rounded hover:bg-canvas-sunken text-text-secondary disabled:opacity-40"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto min-h-0">
          {step === 'upload' && (
            <div className="h-full flex flex-col items-center justify-center p-6 gap-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragOver(true)
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragOver(false)
                  handleFile(e.dataTransfer.files[0])
                }}
                className={`w-full max-w-xl flex flex-col items-center gap-2 border-2 border-dashed rounded-md py-14 px-6 transition-colors ${
                  dragOver ? 'border-brand bg-brand/5' : 'border-border-subtle hover:border-brand'
                }`}
              >
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" className="text-brand">
                  <path d="M12 16V4M7 9l5-5 5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
                <span className="text-sm font-medium text-text-primary">
                  Drop a file here or <span className="text-brand">browse</span>
                </span>
                <span className="text-xs text-text-subtle">CSV or Excel (.xlsx). The first row must be the column headers.</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="hidden"
                onChange={(e) => {
                  handleFile(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              {loadError && <p className="text-sm text-destructive-text">{loadError}</p>}
              <button onClick={downloadTemplate} className="text-xs font-medium text-brand hover:underline">
                Download a CSV template
              </button>
            </div>
          )}

          {step === 'map' && sheet && (
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-5 p-5">
              <div className="min-w-0">
                <p className="text-sm text-text-secondary mb-3">
                  Found <span className="font-medium text-text-primary">{sheet.headers.length} columns</span> and{' '}
                  <span className="font-medium text-text-primary">{sheet.rows.length} rows</span>. Choose which ticket field each column fills.
                </p>
                <div className="border border-border-subtle rounded-md overflow-hidden">
                  <div className="grid grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)] gap-3 px-4 py-2 bg-canvas-base text-[11px] font-bold uppercase tracking-wide text-text-subtle">
                    <span>Column in your file</span>
                    <span />
                    <span>Ticket field</span>
                  </div>
                  <div className="divide-y divide-border-subtle">
                    {sheet.headers.map((header, col) => {
                      const sample = sheet.rows.find((r) => r[col])?.[col] ?? ''
                      const value = mapping[col] ?? ''
                      return (
                        <div key={col} className="grid grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)] gap-3 items-center px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-text-primary truncate" title={header}>
                              {header}
                            </div>
                            <div className="text-xs text-text-subtle truncate" title={sample}>
                              {sample ? `e.g. ${sample}` : 'Empty in every row'}
                            </div>
                          </div>
                          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className={value ? 'text-brand' : 'text-border-bold'}>
                            <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                          <select
                            value={value}
                            onChange={(e) => {
                              const next = [...mapping]
                              const key = e.target.value as FieldKey | ''
                              if (key) next.forEach((m, i) => m === key && (next[i] = ''))
                              next[col] = key
                              setMapping(next)
                            }}
                            className={`w-full h-9 text-sm border rounded-full px-3 bg-canvas-surface ${
                              value ? 'border-brand text-text-primary' : 'border-border-subtle text-text-subtle'
                            }`}
                          >
                            <option value="">Don't import</option>
                            {FIELDS.map((f) => (
                              <option key={f.key} value={f.key}>
                                {f.label}
                                {f.required ? ' *' : ''}
                                {fieldToColumn.has(f.key) && fieldToColumn.get(f.key) !== col ? ' (mapped)' : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="border border-border-subtle rounded-md p-4">
                  <h4 className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-2">Ticket fields</h4>
                  <ul className="space-y-1.5">
                    {FIELDS.map((f) => {
                      const col = fieldToColumn.get(f.key)
                      const mapped = col !== undefined
                      return (
                        <li key={f.key} className="flex items-start gap-2 text-sm" title={f.hint}>
                          <span
                            className={`mt-0.5 w-4 h-4 rounded-full grid place-items-center text-[10px] shrink-0 ${
                              mapped
                                ? 'bg-status-done-bg text-status-done-text'
                                : f.required
                                  ? 'bg-destructive-bg text-destructive-text'
                                  : 'bg-canvas-sunken text-text-subtle'
                            }`}
                          >
                            {mapped ? '✓' : f.required ? '!' : ''}
                          </span>
                          <span className="min-w-0">
                            <span className="text-text-primary">
                              {f.label}
                              {f.required && <span className="text-destructive-text"> *</span>}
                            </span>
                            <span className="block text-xs text-text-subtle truncate">
                              {mapped ? `← ${sheet.headers[col]}` : f.hint}
                            </span>
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </div>

                <div className="border border-border-subtle rounded-md p-4 space-y-3">
                  <h4 className="text-[11px] font-bold uppercase tracking-wide text-text-subtle">Defaults for empty cells</h4>
                  <label className="block text-xs text-text-secondary">
                    Issue type
                    <select
                      value={defaultType}
                      onChange={(e) => setDefaultType(e.target.value as IssueType)}
                      className="mt-1 w-full h-8 text-sm border border-border-subtle rounded-full px-3 bg-canvas-surface capitalize"
                    >
                      {(['story', 'task', 'bug', 'epic', 'release'] as IssueType[]).map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs text-text-secondary">
                    Priority
                    <select
                      value={defaultPriority}
                      onChange={(e) => setDefaultPriority(e.target.value as Priority)}
                      className="mt-1 w-full h-8 text-sm border border-border-subtle rounded-full px-3 bg-canvas-surface"
                    >
                      {(['Low', 'Medium', 'High'] as Priority[]).map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs text-text-secondary">
                    Stage
                    <select
                      value={defaultStageName}
                      onChange={(e) => setDefaultStageName(e.target.value)}
                      className="mt-1 w-full h-8 text-sm border border-border-subtle rounded-full px-3 bg-canvas-surface"
                    >
                      {projectStages.map((s) => (
                        <option key={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs text-text-secondary">
                    Date format in file
                    <select
                      value={dateFormat}
                      onChange={(e) => setDateFormat(e.target.value as DateFormat)}
                      className="mt-1 w-full h-8 text-sm border border-border-subtle rounded-full px-3 bg-canvas-surface"
                    >
                      <option value="dmy">DD/MM/YYYY</option>
                      <option value="mdy">MM/DD/YYYY</option>
                    </select>
                  </label>
                </div>
              </div>
            </div>
          )}

          {step === 'preview' && (
            <div className="p-5">
              <div className="flex flex-wrap gap-2 mb-3 text-xs">
                <span className="rounded-full px-2.5 py-1 bg-status-done-bg text-status-done-text font-medium">{validRows.length} ready</span>
                {warningRows > 0 && (
                  <span className="rounded-full px-2.5 py-1 bg-highlight/10 text-highlight font-medium">{warningRows} with warnings</span>
                )}
                {errorRows > 0 && (
                  <span className="rounded-full px-2.5 py-1 bg-destructive-bg text-destructive-text font-medium">
                    {errorRows} will be skipped
                  </span>
                )}
              </div>
              <div className="border border-border-subtle rounded-md overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-canvas-base text-[11px] font-bold uppercase tracking-wide text-text-subtle">
                    <tr>
                      <th className="text-left px-3 py-2 w-12">Row</th>
                      <th className="text-left px-3 py-2">Type</th>
                      <th className="text-left px-3 py-2">Title</th>
                      <th className="text-left px-3 py-2">Parent</th>
                      <th className="text-left px-3 py-2">Assignees</th>
                      <th className="text-left px-3 py-2">Due</th>
                      <th className="text-left px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {planned.map((r) => (
                      <tr key={r.rowNumber} className={r.errors.length ? 'bg-destructive-bg/40' : ''}>
                        <td className="px-3 py-2 text-text-subtle font-mono text-xs">{r.rowNumber}</td>
                        <td className="px-3 py-2">
                          <IssueTypeBadge type={r.type} />
                        </td>
                        <td className="px-3 py-2 text-text-primary max-w-[260px] truncate" title={r.title}>
                          {r.title || <span className="italic text-text-subtle">empty</span>}
                        </td>
                        <td className="px-3 py-2 text-xs text-text-secondary max-w-[180px] truncate">
                          {r.story?.label ?? r.epic?.label ?? '—'}
                        </td>
                        <td className="px-3 py-2 text-xs text-text-secondary max-w-[160px] truncate">
                          {r.assignedToIds.map((id) => users.find((u) => u.id === id)?.name).join(', ') || '—'}
                        </td>
                        <td className="px-3 py-2 text-xs text-text-secondary whitespace-nowrap">
                          {r.dueDate ? new Date(r.dueDate).toLocaleDateString() : '—'}
                        </td>
                        <td className="px-3 py-2 text-xs">
                          {r.errors.length > 0 ? (
                            <span className="text-destructive-text">{r.errors.join('; ')}</span>
                          ) : r.warnings.length > 0 ? (
                            <span className="text-highlight">{r.warnings.join('; ')}</span>
                          ) : (
                            <span className="text-status-done-text">Ready</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {step === 'importing' && (
            <div className="h-full flex flex-col items-center justify-center gap-3 p-6">
              <p className="text-sm text-text-primary font-medium">
                Creating tickets… {progress} of {validRows.length}
              </p>
              <div className="w-full max-w-md h-2 rounded-full bg-canvas-sunken overflow-hidden">
                <div
                  className="h-full bg-brand transition-[width] duration-200"
                  style={{ width: `${validRows.length ? (progress / validRows.length) * 100 : 0}%` }}
                />
              </div>
              <p className="text-xs text-text-subtle">Keep this window open until it finishes.</p>
            </div>
          )}

          {step === 'done' && (
            <div className="p-5">
              <div className="flex items-center gap-3 mb-4">
                <span
                  className={`w-10 h-10 rounded-full grid place-items-center text-lg ${
                    failed.length ? 'bg-highlight/10 text-highlight' : 'bg-status-done-bg text-status-done-text'
                  }`}
                >
                  {failed.length ? '!' : '✓'}
                </span>
                <div>
                  <p className="text-base font-semibold text-text-primary">
                    Created {succeeded} ticket{succeeded === 1 ? '' : 's'}
                  </p>
                  <p className="text-xs text-text-subtle">
                    {failed.length > 0 && `${failed.length} failed. `}
                    {errorRows > 0 && `${errorRows} skipped during review.`}
                  </p>
                </div>
              </div>
              <div className="border border-border-subtle rounded-md divide-y divide-border-subtle">
                {results.map((r) => (
                  <div key={r.rowNumber} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="font-mono text-xs text-text-subtle w-10 shrink-0">#{r.rowNumber}</span>
                    {r.ticket ? (
                      <>
                        <span className="font-mono text-xs text-text-secondary shrink-0">{r.ticket.key}</span>
                        <span className="text-text-primary truncate">{r.ticket.title}</span>
                      </>
                    ) : (
                      <>
                        <span className="text-text-primary truncate">{r.title}</span>
                        <span className="ml-auto text-xs text-destructive-text shrink-0">{r.error}</span>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-border-subtle shrink-0">
          <div className="text-xs text-text-subtle">
            {step === 'map' && !titleMapped && <span className="text-destructive-text">Map a column to Title to continue.</span>}
          </div>
          <div className="flex gap-2">
            {step === 'map' && (
              <button
                onClick={() => {
                  setStep('upload')
                  setSheet(null)
                  setFileName('')
                }}
                className="text-sm font-medium text-text-secondary border-2 border-border-subtle rounded-full px-4 py-1 hover:bg-canvas-base"
              >
                Choose another file
              </button>
            )}
            {step === 'preview' && (
              <button
                onClick={() => setStep('map')}
                className="text-sm font-medium text-text-secondary border-2 border-border-subtle rounded-full px-4 py-1 hover:bg-canvas-base"
              >
                Back to mapping
              </button>
            )}
            {step === 'map' && (
              <button
                disabled={!titleMapped}
                onClick={() => setStep('preview')}
                className="text-sm font-medium bg-brand text-on-brand border-2 border-transparent rounded-full px-4 py-1 disabled:opacity-40 hover:bg-brand-hover"
              >
                Review {sheet?.rows.length ?? 0} rows
              </button>
            )}
            {step === 'preview' && (
              <button
                disabled={validRows.length === 0}
                onClick={runImport}
                className="text-sm font-medium bg-brand text-on-brand border-2 border-transparent rounded-full px-4 py-1 disabled:opacity-40 hover:bg-brand-hover"
              >
                Import {validRows.length} ticket{validRows.length === 1 ? '' : 's'}
              </button>
            )}
            {(step === 'upload' || step === 'done') && (
              <button
                onClick={onClose}
                className="text-sm font-medium bg-brand text-on-brand border-2 border-transparent rounded-full px-4 py-1 hover:bg-brand-hover"
              >
                {step === 'done' ? 'Done' : 'Cancel'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
