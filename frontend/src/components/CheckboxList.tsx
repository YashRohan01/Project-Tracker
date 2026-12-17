import { useEffect, useRef, useState, type ReactNode } from 'react'
import { keyMatches } from '../lib/ticketSearch'

export interface CheckboxOption {
  value: string
  /** Plain-text label — used for search matching, and as the pill's text if `pill` isn't given. */
  label: string
  /** A ticket's key (e.g. "CRM-114"), so searching by it finds the option too. */
  ticketKey?: string
  /** Optional richer row content shown in the open list; falls back to `label`. */
  content?: ReactNode
  /** Optional richer pill content shown in the closed trigger (e.g. an avatar); falls back to `label`. */
  pill?: ReactNode
}

export function CheckboxList({
  options,
  selectedIds,
  onToggle,
  searchable = false,
  searchPlaceholder = 'Search…',
  emptyMessage = 'No options.',
  triggerPlaceholder = 'Select…',
}: {
  options: CheckboxOption[]
  selectedIds: string[]
  onToggle: (value: string) => void
  searchable?: boolean
  searchPlaceholder?: string
  emptyMessage?: string
  triggerPlaceholder?: string
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [open])

  const q = search.trim().toLowerCase()
  const filtered = q
    ? options.filter((o) => o.label.toLowerCase().includes(q) || (!!o.ticketKey && keyMatches(o.ticketKey, q)))
    : options
  const selected = options.filter((o) => selectedIds.includes(o.value))

  return (
    <div className="relative" ref={ref}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setOpen((o) => !o)
          }
        }}
        className={`w-full min-h-9 flex items-center justify-between gap-2 text-sm border rounded-full px-3 py-1 text-left cursor-pointer transition-colors ${
          open ? 'border-focus-ring' : 'border-border-subtle'
        }`}
      >
        {selected.length === 0 ? (
          <span className="text-text-subtle px-0.5">{searchable ? searchPlaceholder : triggerPlaceholder}</span>
        ) : (
          <span className="flex flex-wrap items-center gap-1 py-0.5">
            {selected.map((o) => (
              <span
                key={o.value}
                className="inline-flex items-center gap-1 bg-canvas-base rounded-full pl-1 pr-1 py-0.5 text-xs font-medium text-text-primary"
              >
                {o.pill ?? o.label}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onToggle(o.value)
                  }}
                  title={`Remove ${o.label}`}
                  className="w-3.5 h-3.5 grid place-items-center rounded-full text-text-subtle hover:bg-canvas-sunken hover:text-destructive-text shrink-0"
                >
                  <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                    <path d="M1 1l6 6M7 1L1 7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                </button>
              </span>
            ))}
          </span>
        )}
        <svg
          width="10"
          height="10"
          viewBox="0 0 12 12"
          fill="none"
          className={`shrink-0 text-text-subtle transition-transform ${open ? 'rotate-180' : ''}`}
        >
          <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      {open && (
        <div className="absolute left-0 top-full mt-1.5 z-30 w-full bg-canvas-surface rounded-md border border-border-subtle flyout-shadow overflow-hidden">
          {searchable && (
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full h-9 text-sm px-3.5 border-b border-border-subtle focus:outline-none"
            />
          )}
          <div className="max-h-40 overflow-y-auto divide-y divide-border-subtle">
            {filtered.length === 0 && <p className="px-2.5 py-2 text-sm text-text-subtle italic">{emptyMessage}</p>}
            {filtered.map((o) => (
              <label key={o.value} className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-canvas-base cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(o.value)}
                  onChange={() => onToggle(o.value)}
                  className="accent-brand shrink-0"
                />
                {o.content ?? <span className="text-text-primary truncate">{o.label}</span>}
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
