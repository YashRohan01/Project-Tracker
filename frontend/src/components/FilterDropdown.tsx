import { useEffect, useRef, useState, type ReactNode } from 'react'

export function FilterDropdown<T extends string>({
  label,
  value,
  options,
  onChange,
  renderIcon,
  icon,
  compact = false,
  neutralValue,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  /** Optional small icon rendered beside the label, on the trigger and in each option row. */
  renderIcon?: (value: T) => ReactNode
  /** Static icon always shown on the trigger, before the label. */
  icon?: ReactNode
  /** A slimmer pill sized to its label rather than a fixed width — for crowded filter rows. */
  compact?: boolean
  /** The choice that means "no filter" (not highlighted). Defaults to the first option. */
  neutralValue?: T
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const current = options.find((o) => o.value === value)
  const active = current && current.value !== (neutralValue ?? options[0]?.value)

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [open])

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
        {icon && <span className="shrink-0 flex items-center">{icon}</span>}
        {renderIcon && current && <span className="shrink-0 flex items-center">{renderIcon(current.value)}</span>}
        <span className={`truncate text-left ${compact ? 'max-w-[9rem]' : 'w-32'}`}>{current?.label ?? ''}</span>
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
                type="radio"
                name={label}
                checked={o.value === value}
                onChange={() => {
                  onChange(o.value)
                  setOpen(false)
                }}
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
