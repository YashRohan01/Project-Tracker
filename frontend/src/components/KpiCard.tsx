import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Skeleton } from './Skeleton'

export type KpiIconName = 'folder' | 'ticket' | 'trend' | 'flag' | 'members' | 'calendar' | 'github' | 'clock' | 'check' | 'gauge'
type Tone = 'blue' | 'orange' | 'red'

function KpiGlyph({ icon }: { icon: KpiIconName }) {
  switch (icon) {
    case 'folder':
      return (
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <path d="M2.5 5.5a1.5 1.5 0 0 1 1.5-1.5h3.4l1.6 2h6.5a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5v-8Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      )
    case 'ticket':
      return (
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <path d="M3 7.5a1.5 1.5 0 0 1 1.5-1.5h11a1.5 1.5 0 0 1 1.5 1.5v1a1.5 1.5 0 0 0 0 3v1a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 12.5v-1a1.5 1.5 0 0 0 0-3v-1Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M12 6v8" stroke="currentColor" strokeWidth="1.4" strokeDasharray="1.6 1.6" />
        </svg>
      )
    case 'trend':
      return (
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <path d="M3 15V9M8 15V5M13 15v-3M17 15V8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )
    case 'flag':
      return (
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <path d="M5 3v14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M5 3.5h8.5l-2 3 2 3H5" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      )
    case 'members':
      return (
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <circle cx="7" cy="6.5" r="2.75" stroke="currentColor" strokeWidth="1.4" />
          <path d="M2.5 15.5c.6-2.6 2.4-4 4.5-4s3.9 1.4 4.5 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="14" cy="7.5" r="2" stroke="currentColor" strokeWidth="1.4" />
          <path d="M13.4 11.7c1.9.1 3.4 1.4 4.1 3.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      )
    case 'calendar':
      return (
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <rect x="3" y="4" width="14" height="13" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
          <path d="M3 8h14M6.5 2.5v3M13.5 2.5v3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      )
    case 'clock':
      return (
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.4" />
          <path d="M10 6v4.5l2.5 1.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'check':
      return (
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.4" />
          <path d="M6.75 10.25l2.25 2.25 4.25-4.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'gauge':
      return (
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <path d="M3.5 13.5a6.5 6.5 0 1 1 13 0" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M10 13.5l3-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      )
    case 'github':
      return (
        <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
          <path d="M10 0C4.48 0 0 4.48 0 10c0 4.42 2.87 8.17 6.84 9.49.5.09.68-.22.68-.48 0-.24-.01-1.02-.01-1.86-2.51.46-3.16-.61-3.36-1.17-.11-.29-.6-1.17-1.03-1.41-.35-.19-.85-.65-.01-.66.79-.01 1.36.73 1.55 1.03.9 1.51 2.34 1.08 2.91.83.09-.65.35-1.08.64-1.33-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.28.1-2.65 0 0 .84-.27 2.75 1.03A9.28 9.28 0 0 1 10 4.58c.85 0 1.7.11 2.5.34 1.9-1.3 2.75-1.03 2.75-1.03.55 1.37.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.69 0 3.84-2.34 4.68-4.57 4.93.36.31.68.91.68 1.85 0 1.34-.01 2.42-.01 2.75 0 .27.18.58.69.48A10 10 0 0 0 20 10c0-5.52-4.48-10-10-10Z" />
        </svg>
      )
  }
}

// Whole class strings (not built from the tone) so Tailwind can see them.
const toneClasses: Record<Tone, { icon: string; iconHover: string; glow: string; value: string }> = {
  blue: {
    icon: 'bg-brand/10 text-brand',
    iconHover: 'group-hover:bg-brand group-hover:text-on-brand',
    glow: 'bg-brand/15',
    value: 'group-hover:text-brand',
  },
  orange: {
    icon: 'bg-highlight/10 text-highlight',
    iconHover: 'group-hover:bg-highlight group-hover:text-on-brand',
    glow: 'bg-highlight/15',
    value: 'group-hover:text-highlight',
  },
  red: {
    icon: 'bg-destructive-bg text-destructive-text',
    iconHover: 'group-hover:bg-destructive-text group-hover:text-on-brand',
    glow: 'bg-destructive-text/15',
    value: 'group-hover:text-destructive-text',
  },
}

/**
 * A KPI tile: icon and label on the left, the figure on the right. With `to` it
 * links within the app, with `href` it opens an external page in a new tab, with
 * `onClick` it acts like a button; with none it is a plain readout. Interactive
 * tiles lift on hover, glow softly, fill their icon, and (when they navigate)
 * slide an arrow in beside the label.
 *
 * `layout="stacked"` is the larger size for a dashboard grid; `layout="inline"`
 * is the compact one for a strip. `progress` (0–100) draws a thin bar along the
 * bottom edge. `loading` swaps the figure for a skeleton while it's still being
 * fetched.
 */
export function KpiCard({
  label,
  value,
  sub,
  icon,
  tone = 'blue',
  layout = 'stacked',
  to,
  href,
  onClick,
  hint,
  progress,
  loading = false,
}: {
  label: string
  value?: string | number
  sub?: string
  icon: KpiIconName
  tone?: Tone
  layout?: 'stacked' | 'inline'
  to?: string
  href?: string
  onClick?: () => void
  /** Tooltip describing what clicking does. */
  hint?: string
  progress?: number
  loading?: boolean
}) {
  const interactive = Boolean(to || href || onClick)
  const navigates = Boolean(to || href)
  const t = toneClasses[tone]
  const large = layout === 'stacked'

  const content: ReactNode = (
    <>
      {interactive && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -top-12 -right-12 h-32 w-32 rounded-full blur-2xl opacity-0 transition-opacity duration-300 group-hover:opacity-100 ${t.glow}`}
        />
      )}
      <div
        className={`relative shrink-0 place-items-center rounded-lg transition-all duration-200 ${
          large ? 'hidden h-11 w-11 sm:grid' : 'grid h-10 w-10'
        } ${t.icon} ${interactive ? `${t.iconHover} group-hover:scale-105` : ''}`}
      >
        <KpiGlyph icon={icon} />
      </div>
      <div className="relative min-w-0 flex-1">
        <div className="flex items-center gap-1">
          <span className="line-clamp-2 text-[11px] font-bold uppercase tracking-wide text-text-subtle">{label}</span>
          {navigates && (
            <svg
              width="12"
              height="12"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
              className="shrink-0 text-brand opacity-0 -translate-x-1 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-0"
            >
              {href ? (
                <path d="M5 11l6-6M6 5h5v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              )}
            </svg>
          )}
        </div>
        {sub && <div className="mt-0.5 truncate text-xs text-text-subtle">{sub}</div>}
      </div>
      <div className="relative shrink-0 text-right">
        {loading ? (
          <Skeleton className={large ? 'h-9 w-14' : 'h-8 w-10'} />
        ) : (
          <div
            className={`font-bold leading-none tracking-tight tabular-nums text-heading transition-colors duration-200 ${
              large ? 'text-3xl sm:text-4xl' : 'text-3xl'
            } ${interactive ? t.value : ''}`}
          >
            {value}
          </div>
        )}
      </div>
      {progress !== undefined && (
        <div className="absolute inset-x-0 bottom-0 h-1 bg-canvas-sunken" aria-hidden="true">
          <div
            className="h-full rounded-r-full bg-gradient-to-r from-brand-soft to-brand transition-[width] duration-700 ease-out"
            style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
          />
        </div>
      )}
    </>
  )

  const base = `group relative flex items-center gap-3 overflow-hidden rounded-xl border border-border-subtle bg-canvas-surface text-left kpi-shadow ${
    large ? 'w-full px-4 py-4 sm:px-5 sm:py-5' : 'min-w-[230px] flex-1 px-4 py-3.5'
  } ${progress !== undefined ? 'pb-[1.4rem]' : ''}`
  const interactiveClasses =
    'cursor-pointer transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-brand/50 kpi-lift active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas-base'
  const className = `${base} ${interactive ? interactiveClasses : ''}`

  if (to) {
    return (
      <Link to={to} title={hint} className={className}>
        {content}
      </Link>
    )
  }
  if (href) {
    return (
      <a href={href} target="_blank" rel="noreferrer" title={hint} className={className}>
        {content}
      </a>
    )
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} title={hint} className={className}>
        {content}
      </button>
    )
  }
  return (
    <div title={hint} className={className}>
      {content}
    </div>
  )
}
