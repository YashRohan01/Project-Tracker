// "Created on …" date filter shared by the project board and My Tickets. The
// active filter lives in the URL (`?created=…`) as a compact string:
//   today | yesterday | 7d | 30d | month   — a preset, resolved against "now"
//   2026-10-05                              — a single day
//   2026-10-01..2026-10-05                  — a range; either end may be empty (open-ended)
// Days are the viewer's local calendar days, since that's what "created today" means to them.

export type DatePreset = 'today' | 'yesterday' | '7d' | '30d' | 'month'

export type DateFilter =
  | { kind: 'preset'; preset: DatePreset }
  | { kind: 'range'; from: string; to: string }

export const DATE_PRESETS: { value: DatePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
]

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

/** Parses a `YYYY-MM-DD` string as a local calendar day, or null when it isn't a real date. */
function parseDay(day: string): Date | null {
  if (!DAY_RE.test(day)) return null
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null
}

export function toDayString(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${m}-${d}`
}

export function parseDateFilter(raw: string | null | undefined): DateFilter | null {
  if (!raw) return null
  const preset = DATE_PRESETS.find((p) => p.value === raw)
  if (preset) return { kind: 'preset', preset: preset.value }

  const [fromRaw, toRaw, ...extra] = raw.split('..')
  if (extra.length > 0) return null
  const from = parseDay(fromRaw) ? fromRaw : ''
  const to = toRaw === undefined ? from : parseDay(toRaw) ? toRaw : ''
  if (!from && !to) return null
  // A reversed range is almost certainly a mix-up, so read it the way it was meant.
  return from && to && from > to ? { kind: 'range', from: to, to: from } : { kind: 'range', from, to }
}

export function serializeDateFilter(filter: DateFilter): string {
  if (filter.kind === 'preset') return filter.preset
  if (filter.from === filter.to) return filter.from
  return `${filter.from}..${filter.to}`
}

/** The filter's window as epoch milliseconds, both ends inclusive (an open end is unbounded). */
export function dateFilterBounds(filter: DateFilter, now: Date = new Date()): { start: number; end: number } {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - 1

  if (filter.kind === 'range') {
    const from = parseDay(filter.from)
    const to = parseDay(filter.to)
    return { start: from ? startOfDay(from) : -Infinity, end: to ? endOfDay(to) : Infinity }
  }

  const daysAgo = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n)
  switch (filter.preset) {
    case 'today':
      return { start: startOfDay(now), end: endOfDay(now) }
    case 'yesterday':
      return { start: startOfDay(daysAgo(1)), end: endOfDay(daysAgo(1)) }
    case '7d':
      return { start: startOfDay(daysAgo(6)), end: endOfDay(now) }
    case '30d':
      return { start: startOfDay(daysAgo(29)), end: endOfDay(now) }
    case 'month':
      return { start: startOfDay(new Date(now.getFullYear(), now.getMonth(), 1)), end: endOfDay(now) }
  }
}

/** True when `iso` falls inside the filter's window; no filter matches everything. */
export function matchesDateFilter(iso: string, filter: DateFilter | null, now: Date = new Date()): boolean {
  if (!filter) return true
  const time = new Date(iso).getTime()
  const { start, end } = dateFilterBounds(filter, now)
  return time >= start && time <= end
}

function shortDay(day: string): string {
  const date = parseDay(day)
  return date ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : day
}

/** Human label for the trigger / chip, e.g. "Last 7 days", "Oct 5, 2026", "Oct 1, 2026 – Oct 5, 2026". */
export function describeDateFilter(filter: DateFilter): string {
  if (filter.kind === 'preset') return DATE_PRESETS.find((p) => p.value === filter.preset)?.label ?? filter.preset
  if (filter.from && filter.from === filter.to) return shortDay(filter.from)
  if (filter.from && filter.to) return `${shortDay(filter.from)} – ${shortDay(filter.to)}`
  if (filter.from) return `From ${shortDay(filter.from)}`
  return `Until ${shortDay(filter.to)}`
}
