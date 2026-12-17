import { useEffect, useRef, useState } from 'react'
import { useAppStore } from '../store/AppStore'
import { IssueTypeBadge, IssueTypeIcon, typeMeta } from './Badges'
import type { IssueType, Ticket } from '../types'

const CONVERTIBLE_TYPES: IssueType[] = ['epic', 'story', 'task', 'bug']

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * The ticket's type badge, which opens a menu to change the type. The ticket keeps
 * its key, comments, attachments and history — only links its new type can't
 * have (e.g. a story's parent story) are dropped, and the backend moves it onto
 * the right board.
 */
export function TicketTypePicker({ ticket }: { ticket: Ticket }) {
  const { tickets, changeTicketType } = useAppStore()
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState<IssueType | null>(null)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  // Releases are their own kind of thing (versions, not work items).
  if (ticket.type === 'release') {
    return (
      <span title={`Issue type: ${typeMeta[ticket.type].label}`}>
        <IssueTypeBadge type={ticket.type} />
      </span>
    )
  }

  // Changing the type would strand the tickets under it, so it has to be emptied first.
  const childTasks = tickets.filter((t) => t.storyId === ticket.id && (t.type === 'task' || t.type === 'bug')).length
  const childOfEpic = tickets.filter((t) => t.epicId === ticket.id).length
  const blockedReason =
    ticket.type === 'story' && childTasks > 0
      ? `This story has ${plural(childTasks, 'task/bug')} under it. Move them to another story to change its type.`
      : ticket.type === 'epic' && childOfEpic > 0
        ? `This epic has ${plural(childOfEpic, 'ticket')} under it. Move them to another epic to change its type.`
        : null

  const titleOf = (id: string | null) => (id ? tickets.find((t) => t.id === id)?.title : undefined)
  // What switching to `type` detaches, so it isn't a surprise.
  function detaches(type: IssueType): string | null {
    const lost: string[] = []
    const story = titleOf(ticket.storyId)
    const epic = titleOf(ticket.epicId)
    const release = titleOf(ticket.releaseId)
    if (story && type !== 'task' && type !== 'bug') lost.push(`story “${story}”`)
    if (epic && type === 'epic') lost.push(`epic “${epic}”`)
    if (release && type !== 'epic') lost.push(`release “${release}”`)
    if (ticket.parentId && type === 'epic') lost.push('its parent task')
    return lost.length > 0 ? `Leaves ${lost.join(' and ')}` : null
  }

  async function pick(type: IssueType) {
    if (type === ticket.type || saving) return
    setSaving(type)
    setError(null)
    try {
      await changeTicketType(ticket.id, type)
      setOpen(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the type.')
    } finally {
      setSaving(null)
    }
  }

  return (
    <div
      ref={ref}
      className="relative"
      onKeyDown={(e) => {
        // Esc closes the menu, not the whole ticket.
        if (e.key === 'Escape' && open) {
          e.stopPropagation()
          setOpen(false)
        }
      }}
    >
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v)
          setError(null)
        }}
        title="Change issue type"
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-0.5 rounded hover:ring-2 hover:ring-brand/20 focus-visible:outline-2 focus-visible:outline-focus-ring"
      >
        <IssueTypeBadge type={ticket.type} />
        <svg width="10" height="10" viewBox="0 0 16 16" fill="none" className="text-text-subtle" aria-hidden="true">
          <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div role="menu" className="absolute left-0 top-full z-50 mt-1.5 w-72 rounded-md border border-border-subtle bg-canvas-surface py-1 flyout-shadow">
          <div className="px-3 pb-1 pt-1.5 text-[10px] font-bold uppercase tracking-wide text-text-subtle">Change type</div>
          {CONVERTIBLE_TYPES.map((type) => {
            const current = type === ticket.type
            const disabled = !current && (!!blockedReason || !!saving)
            const note = current ? null : detaches(type)
            return (
              <button
                key={type}
                type="button"
                role="menuitemradio"
                aria-checked={current}
                disabled={disabled}
                onClick={() => pick(type)}
                className={`flex w-full items-start gap-2.5 px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  current ? 'bg-brand/5' : 'hover:bg-canvas-base'
                }`}
              >
                <span className="mt-0.5">
                  <IssueTypeIcon type={type} size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block ${current ? 'font-semibold text-brand' : 'text-text-primary'}`}>{typeMeta[type].label}</span>
                  {note && <span className="block truncate text-[11px] text-text-subtle" title={note}>{note}</span>}
                </span>
                {current && (
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="mt-0.5 shrink-0 text-brand" aria-hidden="true">
                    <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
                {saving === type && <span className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-brand/20 border-t-brand" />}
              </button>
            )
          })}
          <div className="mt-1 border-t border-border-subtle px-3 pt-2 pb-1.5 text-[11px] leading-snug">
            {blockedReason || error ? (
              <p className="text-destructive-text">{error ?? blockedReason}</p>
            ) : (
              <p className="text-text-subtle">Its key, comments, attachments and history are kept.</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
