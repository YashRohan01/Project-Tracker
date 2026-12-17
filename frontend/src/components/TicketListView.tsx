import { useMemo, useState } from 'react'
import type { Stage, Ticket } from '../types'
import { useAppStore } from '../store/AppStore'
import { Avatar, AvatarStack } from './Avatar'
import { IssueTypeBadge, PriorityBadge, StagePill } from './Badges'
import { CommentIcon } from './TicketCard'
import { priorityOrder } from '../store/AppStore'
import { Pagination } from './Pagination'
import { usePagination } from '../hooks/usePagination'
import { SortControl } from './SortControl'

function formatDate(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

type SortKey = 'createdAt' | 'key' | 'title' | 'stage' | 'priority' | 'dueDate'
type SortDir = 'asc' | 'desc'

const SORT_KEY_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'createdAt', label: 'Created' },
  { value: 'title', label: 'Title' },
  { value: 'dueDate', label: 'Due date' },
  { value: 'priority', label: 'Priority' },
  { value: 'stage', label: 'Stage' },
  { value: 'key', label: 'Key' },
]

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  return (
    <span className="flex flex-col justify-center shrink-0 leading-none">
      <svg width="8" height="5" viewBox="0 0 8 5" fill="none">
        <path d="M4 0L8 5H0L4 0Z" fill="currentColor" opacity={active && dir === 'asc' ? 1 : 0.3} />
      </svg>
      <svg width="8" height="5" viewBox="0 0 8 5" fill="none" className="mt-0.5">
        <path d="M4 5L0 0H8L4 5Z" fill="currentColor" opacity={active && dir === 'desc' ? 1 : 0.3} />
      </svg>
    </span>
  )
}

function SortableHeader({
  label,
  sortKey,
  activeKey,
  dir,
  onSort,
  className,
}: {
  label: string
  sortKey: SortKey
  activeKey: SortKey | null
  dir: SortDir
  onSort: (key: SortKey) => void
  className?: string
}) {
  const active = activeKey === sortKey
  return (
    <th className={`px-4 py-3 ${className ?? ''}`}>
      <button
        onClick={() => onSort(sortKey)}
        className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide transition-colors ${
          active ? 'text-brand' : 'text-text-secondary hover:text-text-primary'
        }`}
      >
        {label}
        <SortIcon active={active} dir={dir} />
      </button>
    </th>
  )
}

export function TicketListView({
  tickets,
  stages,
  onOpen,
}: {
  tickets: Ticket[]
  stages: Stage[]
  onOpen: (id: string) => void
}) {
  const { users, comments } = useAppStore()
  const [sortKey, setSortKey] = useState<SortKey>('createdAt')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const stageOrder = new Map(stages.map((s) => [s.id, s.order]))
  const stageName = new Map(stages.map((s) => [s.id, s.name]))

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  const sorted = useMemo(() => {
    const rows = [...tickets]
    const dir = sortDir === 'asc' ? 1 : -1
    rows.sort((a, b) => {
      switch (sortKey) {
        case 'createdAt':
          return a.createdAt.localeCompare(b.createdAt) * dir
        case 'key':
          return a.key.localeCompare(b.key) * dir
        case 'title':
          return a.title.localeCompare(b.title) * dir
        case 'stage':
          return ((stageOrder.get(a.stageId) ?? 0) - (stageOrder.get(b.stageId) ?? 0)) * dir
        case 'priority':
          return (priorityOrder[a.priority] - priorityOrder[b.priority]) * dir
        case 'dueDate':
          return (a.dueDate ?? '').localeCompare(b.dueDate ?? '') * dir
        default:
          return 0
      }
    })
    return rows
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tickets, sortKey, sortDir, stages])

  const { pageItems, page, pageCount, setPage } = usePagination(sorted)

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-5">
      <div className="flex justify-start mb-2">
        <SortControl sortKey={sortKey} sortDir={sortDir} onKeyChange={setSortKey} onDirChange={setSortDir} options={SORT_KEY_OPTIONS} />
      </div>
      <div className="bg-canvas-surface border border-border-subtle rounded-lg card-shadow overflow-x-auto">
        <table className="w-full text-sm min-w-[780px]">
          <thead>
            <tr className="bg-canvas-base border-b border-border-subtle">
              <SortableHeader label="Key" sortKey="key" activeKey={sortKey} dir={sortDir} onSort={handleSort} />
              <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-text-secondary">Type</th>
              <SortableHeader label="Title" sortKey="title" activeKey={sortKey} dir={sortDir} onSort={handleSort} />
              <SortableHeader label="Stage" sortKey="stage" activeKey={sortKey} dir={sortDir} onSort={handleSort} />
              <SortableHeader label="Priority" sortKey="priority" activeKey={sortKey} dir={sortDir} onSort={handleSort} />
              <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-text-secondary">Assigned to</th>
              <SortableHeader label="Due date" sortKey="dueDate" activeKey={sortKey} dir={sortDir} onSort={handleSort} />
              <th className="w-14 px-2 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-text-secondary">
                <span className="sr-only">Comments</span>
                <CommentIcon size={13} />
              </th>
              <th className="w-10 px-2 py-3" aria-hidden="true" />
            </tr>
          </thead>
          <tbody>
            {pageItems.map((t) => {
              const assignees = users.filter((u) => t.assignedToIds.includes(u.id))
              const commentCount = comments.filter((c) => c.ticketId === t.id).length
              return (
                <tr
                  key={t.id}
                  onClick={() => onOpen(t.id)}
                  className="border-t border-border-subtle hover:bg-canvas-base cursor-pointer transition-colors"
                >
                  <td className="px-4 py-3 font-mono text-xs text-text-subtle whitespace-nowrap">{t.key}</td>
                  <td className="px-4 py-3">
                    <IssueTypeBadge type={t.type} />
                  </td>
                  <td className="px-4 py-3 text-text-primary font-semibold">{t.title}</td>
                  <td className="px-4 py-3">{stageName.has(t.stageId) && <StagePill name={stageName.get(t.stageId)!} />}</td>
                  <td className="px-4 py-3">
                    <PriorityBadge priority={t.priority} />
                  </td>
                  <td className="px-4 py-3">
                    {assignees.length === 0 ? (
                      <div className="flex items-center gap-1.5">
                        <Avatar size={22} />
                        <span className="text-text-secondary">Unassigned</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 min-w-0">
                        <AvatarStack userList={assignees} size={22} />
                        <div className="min-w-0">
                          <div className="text-text-primary font-medium truncate leading-tight">{assignees[0].name}</div>
                          {assignees.length > 1 ? (
                            <div className="text-[11px] text-text-subtle leading-tight">+{assignees.length - 1} more</div>
                          ) : (
                            <div className="text-[11px] text-text-subtle leading-tight truncate">{assignees[0].email}</div>
                          )}
                        </div>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-text-secondary whitespace-nowrap">{formatDate(t.dueDate)}</td>
                  <td className="px-2 py-3">
                    {commentCount > 0 && (
                      <span
                        className="flex items-center gap-1 text-xs text-text-subtle"
                        title={`${commentCount} comment${commentCount === 1 ? '' : 's'}`}
                      >
                        <CommentIcon size={12} />
                        {commentCount}
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-3">
                    <span className="w-7 h-7 grid place-items-center rounded-full border border-border-subtle text-text-subtle">
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                        <path d="M2.5 1.5L6.5 5l-4 3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                  </td>
                </tr>
              )
            })}
            {sorted.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-text-secondary">
                  No tickets match your filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pageCount={pageCount} onChange={setPage} />
    </div>
  )
}
