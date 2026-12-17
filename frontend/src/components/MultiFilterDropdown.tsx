import { useEffect, useRef, useState, type ReactNode } from 'react'

export function MultiFilterDropdown<T extends string>({
  label,
  values,
  options,
  onChange,
  allLabel = 'All',
  icon,
  renderIcon,
  compact = false,
}: {
  label: string
  values: T[]
  options: { value: T; label: string }[]
  onChange: (values: T[]) => void
  /** Shown on the closed trigger when nothing is selected (i.e. no filter applied). */
  allLabel?: string
  /** Static icon always shown on the trigger, e.g. a flag for a priority filter. */
  icon?: ReactNode
  /** Optional per-option icon rendered in each option row (and on the trigger when exactly one is selected). */
  renderIcon?: (value: T) => ReactNode
  /** A slimmer pill sized to its label rather than a fixed width — for crowded filter rows. */
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const active = values.length > 0

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [open])

  function toggle(v: T) {
    onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v])
  }

  const summary =
    values.length === 0
      ? allLabel
      : values.length === 1
        ? (options.find((o) => o.value === values[0])?.label ?? values[0])
        : `${values.length} selected`

  const triggerIcon = values.length === 1 && renderIcon ? renderIcon(values[0]) : icon

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        type="button"
        title={label}
        onClick={() => setOpen((o) => !o)}
        className={`${compact ? 'h-8 pl-3.5' : 'h-9 pl-4'} flex items-center gap-1.5 text-sm border rounded-full pr-3 transition-colors ${
          active
            ? 'border-brand bg-brand/5 text-brand font-medium'
            : 'border-border-subtle bg-canvas-surface text-text-secondary'
        }`}
      >
        {triggerIcon && <span className="shrink-0 flex items-center">{triggerIcon}</span>}
        <span className={`truncate text-left ${compact ? 'max-w-[9rem]' : 'w-32'}`}>{summary}</span>
        <svg
          width="10"
          height="10"
          viewBox="0 0 12 12"
          fill="none"
          className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        >
          <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="absolute left-0 top-full mt-1.5 z-30 w-52 bg-canvas-surface rounded-xl flyout-shadow border border-border-subtle py-1.5">
          {options.map((o) => (
            <label
              key={o.value}
              className="flex items-center gap-2.5 px-3.5 py-1.5 text-sm text-text-primary hover:bg-canvas-sunken cursor-pointer"
            >
              <input
                type="checkbox"
                checked={values.includes(o.value)}
                onChange={() => toggle(o.value)}
                className="accent-brand w-3.5 h-3.5 shrink-0"
              />
              {renderIcon && <span className="shrink-0 flex items-center">{renderIcon(o.value)}</span>}
              <span className="truncate">{o.label}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
