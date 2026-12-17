import { useEffect, useRef, useState } from 'react'

/** A "Sort by" dropdown — the closed trigger just shows the picked key; the
 * Asc/Desc toggle lives inside the option list, next to the selected row,
 * instead of cluttering the always-visible pill. */
export function SortControl<K extends string>({
  sortKey,
  sortDir,
  onKeyChange,
  onDirChange,
  options,
}: {
  sortKey: K
  sortDir: 'asc' | 'desc'
  onKeyChange: (key: K) => void
  onDirChange: (dir: 'asc' | 'desc') => void
  options: { value: K; label: string }[]
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const current = options.find((o) => o.value === sortKey)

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
        title="Sort by"
        onClick={() => setOpen((o) => !o)}
        className="h-9 flex items-center gap-1.5 text-sm border border-border-subtle bg-canvas-surface text-text-secondary rounded-full pl-4 pr-3 transition-colors"
      >
        <span className="truncate w-24 text-left">{current?.label ?? ''}</span>
        <svg width="10" height="10" viewBox="0 0 12 12" fill="none" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}>
          <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="absolute left-0 top-full mt-1.5 z-30 w-72 bg-canvas-surface rounded-xl flyout-shadow border border-border-subtle py-1.5">
          {options.map((o) => {
            const selected = o.value === sortKey
            return (
              <div key={o.value} className="flex items-center gap-2 px-3.5 py-1.5 hover:bg-canvas-sunken">
                <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer text-sm text-text-primary">
                  <input
                    type="radio"
                    name="sort-key"
                    checked={selected}
                    onChange={() => onKeyChange(o.value)}
                    className="accent-brand w-3.5 h-3.5 shrink-0"
                  />
                  <span className="truncate">{o.label}</span>
                </label>
                {selected && (
                  <div className="flex items-center border border-border-subtle rounded-full overflow-hidden shrink-0 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => onDirChange('asc')}
                      title="Ascending"
                      className={`px-2.5 py-1 whitespace-nowrap transition-colors ${
                        sortDir === 'asc' ? 'bg-brand text-on-brand' : 'text-text-secondary hover:bg-canvas-sunken'
                      }`}
                    >
                      Asc
                    </button>
                    <button
                      type="button"
                      onClick={() => onDirChange('desc')}
                      title="Descending"
                      className={`px-2.5 py-1 whitespace-nowrap transition-colors ${
                        sortDir === 'desc' ? 'bg-brand text-on-brand' : 'text-text-secondary hover:bg-canvas-sunken'
                      }`}
                    >
                      Desc
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
