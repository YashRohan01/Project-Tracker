import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { keyMatches } from '../lib/ticketSearch'

// Must match the `zoom` value on html in index.css. Chrome re-multiplies a
// fixed-position element's top/left/width by any ancestor zoom at render
// time, but getBoundingClientRect() already returns post-zoom coordinates —
// so values measured from it have to be divided by this factor before being
// applied as inline top/left/width, or the panel renders offset toward the
// top-left corner (see the same pattern in ProjectListPage.tsx).
const PAGE_ZOOM = 0.9

export interface RadioOption {
  value: string
  /** Plain-text label — used for the closed trigger and for search matching. */
  label: string
  /** A ticket's key (e.g. "CRM-114"), so searching by it finds the option too. */
  ticketKey?: string
  /** Optional richer row content (e.g. an avatar); falls back to `label`. */
  content?: ReactNode
}

export function RadioList({
  name,
  options,
  value,
  onChange,
  allowNone = false,
  noneLabel = 'None',
  searchable = false,
  searchPlaceholder = 'Search…',
  emptyMessage = 'No options.',
  disabled = false,
  placeholder = 'Choose…',
  maxHeightClass = 'max-h-40',
}: {
  name: string
  options: RadioOption[]
  value: string
  onChange: (value: string) => void
  allowNone?: boolean
  noneLabel?: string
  searchable?: boolean
  searchPlaceholder?: string
  emptyMessage?: string
  disabled?: boolean
  /** Closed-trigger text shown when nothing is selected and `searchable` is off. */
  placeholder?: string
  /** Tailwind max-height class for the open option list — controls how many rows show before scrolling. */
  maxHeightClass?: string
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const triggerRef = useRef<HTMLButtonElement | HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [panelPos, setPanelPos] = useState<{ top: number; left: number; width: number } | null>(null)

  // Renders the open panel through a portal (see below) so a scrollable
  // ancestor — e.g. a modal body with overflow-y-auto — can't clip it or let
  // later, unrelated siblings (like a sticky footer) paint over it. Position
  // is tracked in viewport coordinates and kept in sync while open.
  useLayoutEffect(() => {
    if (!open) return
    function updatePosition() {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      setPanelPos({
        top: (rect.bottom + 6) / PAGE_ZOOM,
        left: rect.left / PAGE_ZOOM,
        width: rect.width / PAGE_ZOOM,
      })
    }
    updatePosition()
    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('resize', updatePosition)
    return () => {
      window.removeEventListener('scroll', updatePosition, true)
      window.removeEventListener('resize', updatePosition)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node
      if (triggerRef.current?.contains(target)) return
      if (panelRef.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [open])

  const q = search.trim().toLowerCase()
  const filtered = q
    ? options.filter((o) => o.label.toLowerCase().includes(q) || (!!o.ticketKey && keyMatches(o.ticketKey, q)))
    : options
  const selected = options.find((o) => o.value === value)

  function handleSelect(v: string) {
    onChange(v)
    setOpen(false)
    setSearch('')
  }

  const triggerLabel = selected ? selected.label : value === '' && allowNone ? noneLabel : ''

  return (
    <div className="relative">
      {searchable ? (
        <div className="relative">
          <input
            ref={(el) => {
              triggerRef.current = el
            }}
            type="text"
            disabled={disabled}
            value={open ? search : triggerLabel}
            onFocus={() => {
              setOpen(true)
              setSearch('')
            }}
            onChange={(e) => {
              setSearch(e.target.value)
              setOpen(true)
            }}
            placeholder={searchPlaceholder}
            className={`w-full h-9 text-sm border rounded-full pl-3.5 pr-8 transition-colors ${
              disabled
                ? 'border-border-subtle bg-canvas-sunken text-text-subtle cursor-not-allowed'
                : open
                  ? 'border-focus-ring text-text-primary'
                  : 'border-border-subtle text-text-primary'
            }`}
          />
          <svg
            width="10"
            height="10"
            viewBox="0 0 12 12"
            fill="none"
            className={`absolute right-3.5 top-1/2 -translate-y-1/2 shrink-0 text-text-subtle pointer-events-none transition-transform ${open ? 'rotate-180' : ''}`}
          >
            <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      ) : (
        <button
          ref={(el) => {
            triggerRef.current = el
          }}
          type="button"
          disabled={disabled}
          onClick={() => setOpen((o) => !o)}
          className={`w-full h-9 flex items-center justify-between gap-2 text-sm border rounded-full px-3.5 text-left transition-colors ${
            disabled
              ? 'border-border-subtle bg-canvas-sunken text-text-subtle cursor-not-allowed'
              : open
                ? 'border-focus-ring'
                : 'border-border-subtle'
          }`}
        >
          <span className={`truncate ${triggerLabel ? 'text-text-primary' : 'text-text-subtle'}`}>
            {triggerLabel || placeholder}
          </span>
          <svg
            width="10"
            height="10"
            viewBox="0 0 12 12"
            fill="none"
            className={`shrink-0 text-text-subtle transition-transform ${open ? 'rotate-180' : ''}`}
          >
            <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      {open &&
        panelPos &&
        createPortal(
          <div
            ref={panelRef}
            className="fixed z-[100] bg-canvas-surface rounded-md border border-border-subtle flyout-shadow overflow-hidden"
            style={{ top: panelPos.top, left: panelPos.left, width: panelPos.width }}
          >
            <div className={`${maxHeightClass} overflow-y-auto divide-y divide-border-subtle`}>
              {allowNone && (
                <label className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-canvas-base cursor-pointer">
                  <input
                    type="radio"
                    name={name}
                    checked={value === ''}
                    onChange={() => handleSelect('')}
                    className="accent-brand shrink-0"
                  />
                  <span className="text-text-subtle italic">{noneLabel}</span>
                </label>
              )}
              {filtered.length === 0 && !allowNone && (
                <p className="px-2.5 py-2 text-sm text-text-subtle italic">{emptyMessage}</p>
              )}
              {filtered.map((o) => (
                <label key={o.value} className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-canvas-base cursor-pointer">
                  <input
                    type="radio"
                    name={name}
                    checked={value === o.value}
                    onChange={() => handleSelect(o.value)}
                    className="accent-brand shrink-0"
                  />
                  {o.content ?? <span className="text-text-primary truncate">{o.label}</span>}
                </label>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
