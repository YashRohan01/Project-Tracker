import { useEffect, useState } from 'react'
import { APP_NAME, BrandMark } from './BrandLogo'
import { Skeleton, SkeletonRegion } from './Skeleton'

// Placeholder layouts that mirror the real pages (same paddings, card shapes and
// column widths) so the swap to real content doesn't shift anything around.

type PageVariant = 'dashboard' | 'my-tickets' | 'board' | 'project' | 'table' | 'generic' | 'none'

/** Which page layout the current URL will resolve to — used before the router exists. */
function variantForPath(pathname: string): PageVariant {
  if (pathname === '/') return 'dashboard'
  if (pathname.startsWith('/my-work')) return 'my-tickets'
  if (pathname.startsWith('/login')) return 'none'
  if (/^\/project\/[^/]+\/board/.test(pathname)) return 'board'
  if (/^\/project\/[^/]+\/members/.test(pathname)) return 'table'
  if (/^\/project\/[^/]+\/?$/.test(pathname)) return 'project'
  return 'generic'
}

function KpiSkeleton({ layout }: { layout: 'stacked' | 'inline' }) {
  const large = layout === 'stacked'
  return (
    <div
      className={`flex items-center gap-3 rounded-xl border border-border-subtle bg-canvas-surface card-shadow ${
        large ? 'w-full px-5 py-5' : 'min-w-[230px] flex-1 px-4 py-3.5'
      }`}
    >
      <Skeleton className={`shrink-0 rounded-lg ${large ? 'h-11 w-11' : 'h-10 w-10'}`} />
      <div className="min-w-0 flex-1">
        <Skeleton className="h-3 w-24" />
        {large && <Skeleton className="mt-2 h-3 w-32" />}
      </div>
      <Skeleton className={large ? 'h-9 w-14' : 'h-8 w-10'} />
    </div>
  )
}

function FilterRowSkeleton({ pills, height = 'h-9' }: { pills: number[]; height?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {pills.map((w, i) => (
        <Skeleton key={i} className={`${height} rounded-full`} style={{ width: w }} />
      ))}
    </div>
  )
}

function TableSkeleton({ rows = 5, columns }: { rows?: number; columns: number[] }) {
  const template = columns.map((c) => `${c}fr`).join(' ')
  return (
    <div className="overflow-hidden rounded-md border border-border-subtle bg-canvas-surface card-shadow">
      <div className="grid items-center gap-6 bg-canvas-base px-4 py-3" style={{ gridTemplateColumns: template }}>
        {columns.map((_, i) => (
          <Skeleton key={i} className="h-3 w-16" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div
          key={r}
          className="grid items-center gap-6 border-t border-border-subtle px-4 py-3.5"
          style={{ gridTemplateColumns: template }}
        >
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-8 w-8 shrink-0 rounded" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-3.5 w-3/4" />
              <Skeleton className="mt-1.5 h-2.5 w-1/3" />
            </div>
          </div>
          {columns.slice(1).map((_, c) => (
            <Skeleton key={c} className={`h-3.5 ${c % 3 === 0 ? 'w-3/4' : c % 3 === 1 ? 'w-1/2' : 'w-2/3'}`} />
          ))}
        </div>
      ))}
    </div>
  )
}

function TicketCardSkeleton({ tall = false }: { tall?: boolean }) {
  return (
    <div className="mb-2 rounded border border-border-subtle bg-canvas-surface px-3 py-2.5 card-shadow">
      <Skeleton className="h-2.5 w-16" />
      <Skeleton className="mt-2.5 h-3.5 w-full" />
      {tall && <Skeleton className="mt-1.5 h-3.5 w-3/4" />}
      <div className="mt-3 flex items-center justify-between">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-5 w-5 rounded-full" />
      </div>
    </div>
  )
}

/** Stage columns with a few card placeholders each — also used on its own while a story's board loads. */
export function BoardColumnsSkeleton({ columns = 4, standalone = false }: { columns?: number; standalone?: boolean }) {
  const cardsPerColumn = [3, 2, 3, 1, 2]
  const frame = 'flex-1 min-h-0 overflow-hidden px-4 py-4 sm:px-5'
  const body = (
    <div className="flex h-full gap-3">
        {Array.from({ length: columns }, (_, c) => (
          <div key={c} className="flex h-full min-w-[320px] max-w-[440px] flex-[1_1_340px] flex-col">
            <div className="flex shrink-0 items-center gap-2 px-2 py-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-4 w-6 rounded-full" />
            </div>
            <div className="min-h-0 flex-1 rounded-md bg-canvas-sunken p-2">
              {Array.from({ length: cardsPerColumn[c % cardsPerColumn.length] }, (_, i) => (
                <TicketCardSkeleton key={i} tall={(i + c) % 2 === 0} />
              ))}
            </div>
          </div>
        ))}
      </div>
  )
  return standalone ? (
    <SkeletonRegion label="Loading board" className={frame}>
      {body}
    </SkeletonRegion>
  ) : (
    <div className={frame}>{body}</div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="h-full overflow-hidden">
      <div className="px-4 py-6 sm:px-8 sm:py-8">
        <div className="mb-1 flex items-center justify-between">
          <Skeleton className="h-8 w-40" />
          <div className="flex gap-2">
            <Skeleton className="h-9 w-28 rounded-full" />
            <Skeleton className="h-9 w-36 rounded-full" />
          </div>
        </div>
        <div className="my-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <KpiSkeleton key={i} layout="stacked" />
          ))}
        </div>
        <div className="mb-4">
          <FilterRowSkeleton pills={[224, 196, 196, 160]} />
        </div>
        <TableSkeleton rows={5} columns={[2.2, 2, 1.4, 1.4, 2, 1, 1.4, 0.6]} />
      </div>
    </div>
  )
}

function BoardSkeleton() {
  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-border-subtle bg-canvas-surface">
        <div className="px-4 pt-4 sm:px-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <Skeleton className="h-14 w-14 rounded-md" />
            <div>
              <Skeleton className="h-7 w-48 rounded-full" />
              <div className="mt-3 flex items-center gap-2">
                <Skeleton className="h-5 w-5 rounded-full" />
                <Skeleton className="h-3 w-40" />
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-9 w-24 rounded-full" />
            <Skeleton className="h-9 w-24 rounded-full" />
            <Skeleton className="h-9 w-32 rounded-full" />
          </div>
        </div>
        </div>
        <div className="px-4 pb-3 sm:px-5">
          <FilterRowSkeleton height="h-8" pills={[224, 112, 128, 120, 132, 132, 128, 88, 104, 108]} />
        </div>
      </div>
      <BoardColumnsSkeleton columns={5} />
    </div>
  )
}

function MyTicketsSkeleton() {
  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-border-subtle bg-canvas-surface px-4 pb-3 pt-4 sm:px-5">
        <div className="mb-3">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="mt-2 h-3 w-96 max-w-full" />
        </div>
        <FilterRowSkeleton pills={[208, 132, 120, 140, 130]} />
      </div>
      <BoardColumnsSkeleton columns={4} />
    </div>
  )
}

function ProjectSkeleton() {
  return (
    <div className="h-full overflow-hidden">
      <div className="px-4 py-4 sm:px-8 sm:py-5">
        <div className="mb-5 rounded-md border border-border-subtle bg-canvas-surface p-5 card-shadow sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-center gap-3">
              <Skeleton className="h-8 w-8 rounded" />
              <Skeleton className="h-14 w-14 rounded-md" />
              <div>
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="mt-2 h-7 w-56" />
                <Skeleton className="mt-2 h-3 w-64" />
              </div>
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-9 w-24 rounded-full" />
              <Skeleton className="h-9 w-32 rounded-full" />
            </div>
          </div>
        </div>
        <div className="mb-1 flex flex-wrap gap-3">
          {Array.from({ length: 5 }, (_, i) => (
            <KpiSkeleton key={i} layout="inline" />
          ))}
        </div>
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="min-w-0 lg:col-span-2">
            {[0, 1].map((i) => (
              <div key={i} className="mb-6 max-w-2xl rounded-md border border-border-subtle bg-canvas-surface p-4 card-shadow">
                <Skeleton className="h-3 w-24" />
                <div className="mt-3 flex flex-col gap-2">
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-3.5 w-11/12" />
                  <Skeleton className="h-3.5 w-2/3" />
                </div>
              </div>
            ))}
          </div>
          <div className="rounded-md border border-border-subtle bg-canvas-surface p-4 card-shadow">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="flex items-center gap-2.5 border-b border-border-subtle py-2.5 last:border-b-0">
                <Skeleton className="h-6 w-6 shrink-0 rounded" />
                <Skeleton className="h-3 w-16" />
                <Skeleton className="ml-auto h-3.5 w-24" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function TablePageSkeleton() {
  return (
    <div className="h-full overflow-hidden">
      <div className="px-4 py-4 sm:px-8 sm:py-5">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 rounded" />
            <div>
              <Skeleton className="h-6 w-28" />
              <Skeleton className="mt-2 h-3 w-56" />
            </div>
          </div>
          <Skeleton className="h-9 w-64 rounded-full" />
        </div>
        <TableSkeleton rows={6} columns={[2, 2.4, 1.6, 1, 1.2, 0.8, 0.8, 0.8]} />
      </div>
    </div>
  )
}

function GenericSkeleton() {
  return (
    <div className="h-full overflow-hidden">
      <div className="px-4 py-6 sm:px-8 sm:py-8">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="mt-3 h-3 w-80 max-w-full" />
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="rounded-md border border-border-subtle bg-canvas-surface p-4 card-shadow">
              <Skeleton className="h-3 w-28" />
              <div className="mt-3 flex flex-col gap-2">
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-3/4" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Just the page body, for showing inside an existing shell. */
export function PageSkeleton({ variant }: { variant: PageVariant }) {
  switch (variant) {
    case 'dashboard':
      return <DashboardSkeleton />
    case 'my-tickets':
      return <MyTicketsSkeleton />
    case 'board':
      return <BoardSkeleton />
    case 'project':
      return <ProjectSkeleton />
    case 'table':
      return <TablePageSkeleton />
    case 'none':
      return null
    default:
      return <GenericSkeleton />
  }
}

const HEADER_HEIGHT = 56
const SIDEBAR_WIDTH = 240
const SLOW_START_MS = 5_000

/** Free hosting puts the server to sleep when idle, so explain a long first load. */
function WakingNote() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_START_MS)
    return () => window.clearTimeout(timer)
  }, [])
  if (!slow) return null
  return (
    <div className="fixed inset-x-0 bottom-8 z-50 px-4 text-center">
      <span className="inline-block rounded-full bg-tooltip px-4 py-2 text-sm font-medium text-on-tooltip">
        The server is waking up. This can take about a minute.
      </span>
    </div>
  )
}

/**
 * The whole app while its first data load is in flight: the real header and
 * sidebar frame (same sizes as AppShell) with placeholder content, shaped like
 * the page the URL points at. It runs before the router exists, so it reads the
 * path straight from the location.
 */
export function AppLoadingSkeleton() {
  const variant = variantForPath(window.location.pathname)

  if (variant === 'none') {
    return (
      <div className="h-screen w-screen bg-canvas-base" role="status" aria-busy="true" aria-label="Loading">
        <WakingNote />
      </div>
    )
  }

  return (
    <SkeletonRegion label="Loading" className="h-screen w-screen overflow-hidden">
      <header
        className="fixed left-0 right-0 top-0 z-50 flex items-center justify-between border-b border-border-subtle bg-canvas-surface px-3 sm:px-4"
        style={{ height: HEADER_HEIGHT }}
      >
        <div className="flex items-center gap-2 font-semibold text-text-primary sm:gap-3">
          <BrandMark />
          <span className="hidden sm:inline">{APP_NAME}</span>
        </div>
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-[30px] w-[30px] rounded-full" />
          <div className="hidden sm:block">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-1.5 h-2.5 w-14" />
          </div>
        </div>
      </header>

      <aside
        className="fixed bottom-0 left-0 z-40 hidden flex-col bg-nav-bg px-2 pt-12 md:flex"
        style={{ top: HEADER_HEIGHT, width: SIDEBAR_WIDTH }}
      >
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="mb-0.5 flex items-center gap-2 px-2.5 py-2">
            <Skeleton dark className="h-4 w-4 rounded" />
            <Skeleton dark className={`h-3 ${i % 2 === 0 ? 'w-24' : 'w-32'}`} />
          </div>
        ))}
        <div className="mb-2 mt-4 px-3">
          <Skeleton dark className="h-2.5 w-28" />
        </div>
        {[0, 1, 2].map((i) => (
          <div key={i} className="mb-0.5 flex items-center gap-2 px-2.5 py-2">
            <Skeleton dark className="h-6 w-6 rounded" />
            <Skeleton dark className={`h-3 ${i === 1 ? 'w-16' : 'w-24'}`} />
          </div>
        ))}
      </aside>

      <main className="absolute bottom-0 right-0 left-0 overflow-hidden bg-canvas-base md:left-[240px]" style={{ top: HEADER_HEIGHT }}>
        <PageSkeleton variant={variant} />
      </main>
      <WakingNote />
    </SkeletonRegion>
  )
}
