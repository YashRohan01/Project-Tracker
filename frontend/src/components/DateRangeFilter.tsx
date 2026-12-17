import { useEffect, useId, useRef, useState } from 'react'
import {
  DATE_PRESETS,
  describeDateFilter,
  toDayString,
  type DateFilter,
} from '../lib/dateFilter'

type CustomMode = 'day' | 'range'
type Choice = 'any' | 'custom' | (typeof DATE_PRESETS)[number]['value']

function CalendarGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" className="shrink-0" aria-hidden="true">
      <rect x="2.5" y="3.5" width="11" height="10" rx="1.3" stroke="currentColor" strokeWidth="1.3" />
      <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

/**
 * Pill-style "created on" filter, laid out like the other filter dropdowns: a
 * list of radio options (any time, a few presets, or a custom single day /
 * from–to range). It only reports the choice; callers decide how it's stored.
 */
export function DateRangeFilter({
  value,
  onChange,
  label = 'Created date',
  compact = false,
}: {
  value: DateFilter | null
  onChange: (value: DateFilter | null) => void
  label?: string
  /** Same height as the other slim controls in a crowded filter row. */
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [customOpen, setCustomOpen] = useState(false)
  const [mode, setMode] = useState<CustomMode>('day')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  const groupName = useId()
  const today = toDayString(new Date())
  const active = value !== null

  // Which radio is on: the applied preset, or "custom" while editing/applied.
  const choice: Choice = customOpen ? 'custom' : value === null ? 'any' : value.kind === 'preset' ? value.preset : 'custom'

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function toggleOpen() {
    if (!open) {
      // Start the custom fields from the current custom selection, if there is one.
      if (value?.kind === 'range') {
        setFrom(value.from)
        setTo(value.to)
        setMode(value.from && value.from === value.to ? 'day' : 'range')
        setCustomOpen(true)
      } else {
        setFrom('')
        setTo('')
        setMode('day')
        setCustomOpen(false)
      }
    }
    setOpen((o) => !o)
  }

  function pick(next: DateFilter | null) {
    onChange(next)
    setOpen(false)
  }

  const canApply = mode === 'day' ? !!from : !!from || !!to

  function applyCustom() {
    if (!canApply) return
    if (mode === 'day') pick({ kind: 'range', from, to: from })
    else {
      const swap = from && to && from > to
      pick({ kind: 'range', from: swap ? to : from, to: swap ? from : to })
    }
  }

  const options: { key: Choice; label: string; onSelect: () => void }[] = [
    { key: 'any', label: 'Any time', onSelect: () => pick(null) },
    ...DATE_PRESETS.map((p) => ({
      key: p.value as Choice,
      label: p.label,
      onSelect: () => pick({ kind: 'preset', preset: p.value }),
    })),
    { key: 'custom', label: 'Custom…', onSelect: () => setCustomOpen(true) },
  ]

  return (
    <div className="relative shrink-0" ref={ref}>
      <div
        className={`${compact ? 'h-8' : 'h-9'} flex items-center border rounded-full transition-colors ${
          active ? 'border-brand bg-brand/5 text-brand font-medium' : 'border-border-subtle bg-canvas-surface text-text-secondary'
        }`}
      >
        <button
          type="button"
          title={label}
          onClick={toggleOpen}
          className={`h-full flex items-center gap-1.5 text-sm pl-4 ${active ? 'pr-1.5' : 'pr-3'}`}
        >
          <CalendarGlyph />
          <span className="truncate max-w-[11rem] text-left">{value ? describeDateFilter(value) : label}</span>
          {!active && (
            <svg
              width="10"
              height="10"
              viewBox="0 0 12 12"
              fill="none"
              className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
            >
              <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </button>
        {active && (
          <button
            type="button"
            title="Clear date filter"
            aria-label="Clear date filter"
            onClick={() => pick(null)}
            className="h-full pl-1 pr-3 grid place-items-center hover:text-brand-hover"
          >
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
              <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 top-full mt-1.5 z-30 w-60 max-w-[calc(100vw-2rem)] bg-canvas-surface rounded-xl flyout-shadow border border-border-subtle py-1.5">
          {options.map((o) => (
            <label
              key={o.key}
              className="flex items-center gap-2.5 px-3.5 py-1.5 text-sm text-text-primary hover:bg-canvas-sunken cursor-pointer"
            >
              <input
                type="radio"
                name={groupName}
                checked={choice === o.key}
                onChange={o.onSelect}
                className="accent-brand w-3.5 h-3.5 shrink-0"
              />
              <span className="truncate">{o.label}</span>
            </label>
          ))}

          {customOpen && (
            <div className="mt-1.5 pt-2.5 pb-1 px-3.5 border-t border-border-subtle">
              <div className="flex items-center border border-border-subtle rounded-full overflow-hidden text-xs w-fit mb-2.5">
                {(['day', 'range'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`px-3 py-1 transition-colors ${
                      mode === m ? 'bg-brand text-on-brand' : 'text-text-secondary hover:bg-canvas-sunken'
                    }`}
                  >
                    {m === 'day' ? 'Day' : 'Range'}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <label className="flex-1 min-w-0">
                  <span className="block text-[11px] text-text-subtle mb-0.5">{mode === 'day' ? 'Date' : 'From'}</span>
                  <input
                    type="date"
                    value={from}
                    max={mode === 'range' && to ? to : today}
                    onChange={(e) => setFrom(e.target.value)}
                    className="w-full h-8 text-sm border border-border-subtle rounded-lg px-2 focus:border-focus-ring focus:outline-none"
                  />
                </label>
                {mode === 'range' && (
                  <label className="flex-1 min-w-0">
                    <span className="block text-[11px] text-text-subtle mb-0.5">To</span>
                    <input
                      type="date"
                      value={to}
                      min={from || undefined}
                      max={today}
                      onChange={(e) => setTo(e.target.value)}
                      className="w-full h-8 text-sm border border-border-subtle rounded-lg px-2 focus:border-focus-ring focus:outline-none"
                    />
                  </label>
                )}
              </div>

              <div className="flex justify-end mt-2.5 mb-1">
                <button
                  type="button"
                  onClick={applyCustom}
                  disabled={!canApply}
                  className="text-xs font-medium bg-brand hover:bg-brand-hover text-on-brand rounded-full px-4 h-8 disabled:opacity-40"
                >
                  Apply
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
