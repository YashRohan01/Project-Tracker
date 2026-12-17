import type { ReactNode } from 'react'

/**
 * Collapses a long page range down to a handful of buttons — always the
 * first and last page, the current page and its immediate neighbors, and an
 * "…" for whatever's skipped in between. Keeps `pageCount` low (<=7)
 * unabbreviated.
 */
function pageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  const delta = 1
  const left = Math.max(2, current - delta)
  const right = Math.min(total - 1, current + delta)
  const pages: (number | 'ellipsis')[] = [1]
  if (left > 2) pages.push('ellipsis')
  for (let i = left; i <= right; i++) pages.push(i)
  if (right < total - 1) pages.push('ellipsis')
  if (total > 1) pages.push(total)
  return pages
}

export function Pagination({
  page,
  pageCount,
  onChange,
  summary,
}: {
  page: number
  pageCount: number
  onChange: (page: number) => void
  /** Optional "Showing X–Y of Z" style label, shown above the page buttons. */
  summary?: ReactNode
}) {
  if (pageCount <= 1 && !summary) return null
  return (
    <div className="flex flex-col items-center gap-2 mt-4">
      {summary && <div className="text-xs text-text-subtle">{summary}</div>}
      {pageCount > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            disabled={page === 1}
            onClick={() => onChange(page - 1)}
            className="w-9 h-9 grid place-items-center rounded border border-border-subtle text-text-secondary disabled:opacity-30 hover:border-brand hover:text-brand"
          >
            ‹
          </button>
          {pageNumbers(page, pageCount).map((n, i) =>
            n === 'ellipsis' ? (
              <span key={`e${i}`} className="w-9 h-9 grid place-items-center text-sm text-text-subtle">
                …
              </span>
            ) : (
              <button
                key={n}
                onClick={() => onChange(n)}
                className={`w-9 h-9 grid place-items-center rounded text-sm font-medium ${
                  n === page ? 'bg-brand text-on-brand' : 'text-text-secondary hover:bg-canvas-sunken'
                }`}
              >
                {n}
              </button>
            ),
          )}
          <button
            disabled={page === pageCount}
            onClick={() => onChange(page + 1)}
            className="w-9 h-9 grid place-items-center rounded border border-border-subtle text-text-secondary disabled:opacity-30 hover:border-brand hover:text-brand"
          >
            ›
          </button>
        </div>
      )}
    </div>
  )
}
