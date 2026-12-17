import type { CSSProperties, ReactNode } from 'react'

/**
 * A shimmering placeholder block. Give it a size and shape with utility classes
 * (`h-4 w-24`, `rounded-full`, …); it defaults to softly rounded corners.
 * Use `dark` on the sidebar.
 */
export function Skeleton({
  className = '',
  style,
  dark = false,
}: {
  className?: string
  style?: CSSProperties
  dark?: boolean
}) {
  const shape = /\brounded/.test(className) ? '' : 'rounded-md'
  return <div aria-hidden="true" className={`skeleton ${dark ? 'skeleton-dark' : ''} ${shape} ${className}`} style={style} />
}

/**
 * Wraps a group of skeletons so assistive tech announces one "Loading…" instead
 * of reading nothing (the blocks themselves are hidden from it).
 */
export function SkeletonRegion({
  label = 'Loading',
  className = '',
  children,
}: {
  label?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={className}>
      <span className="sr-only">{label}…</span>
      {children}
    </div>
  )
}

/** A few stacked text-line placeholders; the last line is shorter, like a paragraph. */
export function SkeletonLines({ lines = 2, className = '' }: { lines?: number; className?: string }) {
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={`h-3 ${i === lines - 1 && lines > 1 ? 'w-2/3' : 'w-full'}`} />
      ))}
    </div>
  )
}

/** Placeholder rows for a bordered list (pull requests, commits, …). */
export function ListSkeleton({ rows = 3, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <SkeletonRegion label={label}>
      <div className="border border-border-subtle rounded-md divide-y divide-border-subtle">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-start gap-2.5 px-2.5 py-2.5">
            <Skeleton className="h-3.5 w-3.5 rounded-full mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <Skeleton className={`h-3.5 ${i % 2 === 0 ? 'w-3/4' : 'w-2/3'}`} />
              <Skeleton className="h-2.5 w-1/2 mt-2" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  )
}
