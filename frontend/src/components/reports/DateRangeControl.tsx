import { useState } from 'react'
import { rangeFromPreset, type DateRange, type RangePreset } from '../../lib/reports'

const presets: { value: RangePreset; label: string }[] = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: 'all', label: 'All time' },
]

function toInputValue(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parseLocalDateInput(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const [, y, m, d] = match
  return new Date(Number(y), Number(m) - 1, Number(d))
}

export function DateRangeControl({
  range,
  onChange,
}: {
  range: DateRange
  onChange: (range: DateRange) => void
}) {
  const [activePreset, setActivePreset] = useState<RangePreset | null>('30d')

  function applyPreset(preset: RangePreset) {
    setActivePreset(preset)
    onChange(rangeFromPreset(preset, new Date()))
  }

  function setCustomStart(value: string) {
    const picked = parseLocalDateInput(value)
    if (!picked) return
    picked.setHours(0, 0, 0, 0)
    setActivePreset(null)
    onChange({ start: picked, end: range.end })
  }

  function setCustomEnd(value: string) {
    const picked = parseLocalDateInput(value)
    if (!picked) return
    picked.setHours(23, 59, 59, 999)
    setActivePreset(null)
    onChange({ start: range.start, end: picked })
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="h-8 flex items-center border border-border-subtle rounded-full overflow-hidden shrink-0">
        {presets.map((p) => (
          <button
            key={p.value}
            onClick={() => applyPreset(p.value)}
            className={`h-full px-2.5 text-xs font-medium transition-colors ${
              activePreset === p.value ? 'bg-brand text-on-brand' : 'text-text-secondary hover:bg-canvas-sunken'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <input
        type="date"
        value={toInputValue(range.start)}
        onChange={(e) => setCustomStart(e.target.value)}
        className="h-8 text-sm border border-border-subtle rounded-full px-3"
      />
      <span className="text-text-subtle text-xs">to</span>
      <input
        type="date"
        value={toInputValue(range.end)}
        onChange={(e) => setCustomEnd(e.target.value)}
        className="h-8 text-sm border border-border-subtle rounded-full px-3"
      />
    </div>
  )
}
