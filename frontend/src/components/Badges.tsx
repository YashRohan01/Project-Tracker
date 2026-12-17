import type { IssueType, Priority } from '../types'

export const priorityColor: Record<Priority, string> = {
  High: 'var(--color-priority-high)',
  Medium: 'var(--color-priority-medium)',
  Low: 'var(--color-priority-low)',
}

/** A see-through wash of a colour token, for backgrounds behind text in that colour. */
export const tint = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`

export function PriorityIcon({ priority }: { priority: Priority }) {
  const color = priorityColor[priority]
  const label = `${priority} priority`
  if (priority === 'High') {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-label={label}>
        <path d="M8 3l6 6H2z" fill={color} />
        <path d="M8 8l6 6H2z" fill={color} opacity="0.5" />
      </svg>
    )
  }
  if (priority === 'Medium') {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-label={label}>
        <rect x="2" y="5" width="12" height="2.4" fill={color} />
        <rect x="2" y="9" width="12" height="2.4" fill={color} />
      </svg>
    )
  }
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-label={label}>
      <path d="M8 13L2 7h12z" fill={color} />
    </svg>
  )
}

export const typeMeta: Record<IssueType, { label: string; color: string; glyph: string }> = {
  epic: { label: 'Epic', color: 'var(--color-type-epic)', glyph: '⚡' },
  story: { label: 'Story', color: 'var(--color-type-story)', glyph: '▲' },
  task: { label: 'Task', color: 'var(--color-type-task)', glyph: '✓' },
  bug: { label: 'Bug', color: 'var(--color-type-bug)', glyph: '●' },
  release: { label: 'Release', color: 'var(--color-type-release)', glyph: '🚀' },
}

function IssueTypeGlyphPaths({ type }: { type: IssueType }) {
  if (type === 'epic') {
    return <path d="M9 1.5 3 9h4l-1 5.5 6.5-8H8.5L9 1.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
  }
  if (type === 'story') {
    return (
      <>
        <path d="M4 2h5l3 3v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M5.5 8h5M5.5 10.5h5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      </>
    )
  }
  if (type === 'task') {
    return (
      <>
        <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.3" />
        <path d="M5.3 8.2 7.2 10l3.5-4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      </>
    )
  }
  if (type === 'bug') {
    return (
      <>
        <path d="M6 4.5h4M8 4.5V3M6 3.8 5 2.5M10 3.8l1-1.3" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
        <rect x="5" y="5.5" width="6" height="7" rx="3" stroke="currentColor" strokeWidth="1.3" />
        <path d="M5 8h-1.5M11 8h1.5M5.5 12 3.8 13.3M10.5 12l1.7 1.3" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
      </>
    )
  }
  return (
    <>
      <path
        d="M8 1.5c2.5 1.5 3.5 4 3 8-1 1-1.8 1.8-3 2.5-1.2-.7-2-1.5-3-2.5-.5-4 .5-6.5 3-8Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="8" cy="6.5" r="1.2" stroke="currentColor" strokeWidth="1.1" />
      <path d="M6 11.5 4.5 14M10 11.5 11.5 14" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
    </>
  )
}

export function IssueTypeIcon({ type, size = 16, color }: { type: IssueType; size?: number; color?: string }) {
  const meta = typeMeta[type]
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      style={{ color: color ?? meta.color }}
      className="shrink-0"
      aria-label={meta.label}
    >
      <title>{meta.label}</title>
      <IssueTypeGlyphPaths type={type} />
    </svg>
  )
}

export function IssueTypeBadge({ type }: { type: IssueType }) {
  const meta = typeMeta[type]
  return (
    <span
      className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-[10px] font-bold uppercase tracking-wide"
      style={{ background: tint(meta.color, 12), color: meta.color }}
    >
      <IssueTypeIcon type={type} size={10} />
      {meta.label}
    </span>
  )
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const map: Record<Priority, string> = {
    High: 'bg-status-blocked-bg text-status-blocked-text',
    Medium: 'bg-status-review-bg text-status-review-text',
    Low: 'bg-status-todo-bg text-status-todo-text',
  }
  return (
    <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${map[priority]}`}>
      <PriorityIcon priority={priority} />
      {priority}
    </span>
  )
}

export function StagePill({ name, tone }: { name: string; tone?: 'todo' | 'progress' | 'review' | 'done' | 'blocked' }) {
  const map: Record<string, string> = {
    todo: 'bg-status-todo-bg text-status-todo-text',
    progress: 'bg-status-inprogress-bg text-status-inprogress-text',
    review: 'bg-status-review-bg text-status-review-text',
    done: 'bg-status-done-bg text-status-done-text',
    blocked: 'bg-status-blocked-bg text-status-blocked-text',
  }
  const cls = map[tone ?? guessTone(name)]
  return <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${cls}`}>{name}</span>
}

function guessTone(name: string): keyof typeof toneMap {
  const n = name.toLowerCase()
  if (n.includes('done') || n.includes('closed')) return 'done'
  if (n.includes('block')) return 'blocked'
  if (n.includes('review') || n.includes('qa')) return 'review'
  if (n.includes('progress')) return 'progress'
  return 'todo'
}

const toneMap = { todo: 0, progress: 0, review: 0, done: 0, blocked: 0 }
