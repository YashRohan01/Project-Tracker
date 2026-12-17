import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAppStore } from '../store/AppStore'
import { Avatar } from '../components/Avatar'
import { Pagination } from '../components/Pagination'
import { usePagination } from '../hooks/usePagination'
import { buildFinalStageIds, isWorkItem } from '../lib/reports'
import type { User } from '../types'

type SortKey = 'name' | 'joined' | 'assigned' | 'open' | 'solved'
type SortDir = 'asc' | 'desc'

interface MemberRow {
  user: User
  joinedAt: string | null
  /** Work items in this project assigned to the member. */
  assigned: number
  /** …of which are still open. */
  open: number
  /** …of which are done (in their board's last stage). */
  solved: number
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function SortHeader({
  label,
  sortKey,
  active,
  dir,
  onSort,
  align = 'left',
}: {
  label: string
  sortKey: SortKey
  active: SortKey
  dir: SortDir
  onSort: (key: SortKey) => void
  align?: 'left' | 'right'
}) {
  const isActive = active === sortKey
  return (
    <th className={`px-4 py-2.5 whitespace-nowrap ${align === 'right' ? 'text-right' : ''}`} aria-sort={isActive ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 uppercase tracking-wide font-bold text-[11px] hover:text-brand ${
          isActive ? 'text-brand' : ''
        }`}
      >
        {label}
        <svg
          width="9"
          height="9"
          viewBox="0 0 12 12"
          fill="none"
          className={`transition-transform ${isActive ? 'opacity-100' : 'opacity-0'} ${isActive && dir === 'asc' ? 'rotate-180' : ''}`}
        >
          <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </th>
  )
}

export function ProjectMembersPage() {
  const { getProjectBySlug, getProjectPath, users, tickets, stages } = useAppStore()
  const { projectSlug } = useParams()

  const project = projectSlug ? getProjectBySlug(projectSlug) : undefined

  const [search, setSearch] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [sortDir, setSortDir] = useState<SortDir>('asc')

  const rows = useMemo<MemberRow[]>(() => {
    if (!project) return []
    // "Solved" is a ticket in the last stage of its own board — a task's board is its story's.
    const finalStageIds = buildFinalStageIds(stages.filter((s) => s.projectId === project.id))
    const work = tickets.filter((t) => t.projectId === project.id && isWorkItem(t))
    return project.memberIds
      .map((id) => users.find((u) => u.id === id))
      .filter((u): u is User => !!u)
      .map((user) => {
        const mine = work.filter((t) => t.assignedToIds.includes(user.id))
        const solved = mine.filter((t) => finalStageIds.has(t.stageId)).length
        return {
          user,
          joinedAt: project.memberJoinedAt?.[user.id] ?? null,
          assigned: mine.length,
          open: mine.length - solved,
          solved,
        }
      })
  }, [project, users, tickets, stages])

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const dir = sortDir === 'asc' ? 1 : -1
    return rows
      .filter((r) => !q || r.user.name.toLowerCase().includes(q) || r.user.email.toLowerCase().includes(q))
      .sort((a, b) => {
        switch (sortKey) {
          case 'joined':
            // Members with no recorded join date sort last whichever way you're sorting.
            if (!a.joinedAt || !b.joinedAt) return a.joinedAt ? -1 : b.joinedAt ? 1 : 0
            return a.joinedAt.localeCompare(b.joinedAt) * dir
          case 'assigned':
            return (a.assigned - b.assigned) * dir
          case 'open':
            return (a.open - b.open) * dir
          case 'solved':
            return (a.solved - b.solved) * dir
          case 'name':
          default:
            return a.user.name.localeCompare(b.user.name) * dir
        }
      })
  }, [rows, search, sortKey, sortDir])

  const paging = usePagination(visibleRows)

  function changeSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      // Counts and dates are most useful biggest/newest first; names A→Z.
      setSortDir(key === 'name' ? 'asc' : 'desc')
    }
  }

  if (!project) {
    return (
      <div className="h-full grid place-items-center">
        <div className="text-center">
          <p className="text-text-secondary mb-3">Project not found or you don't have access.</p>
          <Link to="/" className="text-brand font-medium text-sm">
            Back to projects
          </Link>
        </div>
      </div>
    )
  }

  const totalSolved = rows.reduce((sum, r) => sum + r.solved, 0)

  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 py-4 sm:px-8 sm:py-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to={getProjectPath(project.id)}
              title="Back to project"
              className="w-8 h-8 shrink-0 grid place-items-center rounded text-text-secondary hover:text-brand hover:bg-canvas-sunken transition-colors"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M13 8H3M7 4L3 8l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-text-primary leading-tight">Members</h1>
              <p className="text-sm text-text-secondary truncate">
                <Link to={getProjectPath(project.id)} className="font-medium hover:text-brand">
                  {project.name}
                </Link>
                {' · '}
                {rows.length} member{rows.length === 1 ? '' : 's'} · {totalSolved} ticket{totalSolved === 1 ? '' : 's'} solved
              </p>
            </div>
          </div>
          <div className="relative">
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-subtle pointer-events-none"
            >
              <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.4" />
              <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search members…"
              className={`h-9 text-sm border rounded-full pl-9 pr-4 w-full sm:w-64 focus:bg-canvas-surface focus:border-focus-ring focus:outline-none ${
                search.trim() ? 'border-brand bg-brand/5 text-brand font-medium' : 'border-border-subtle bg-canvas-surface'
              }`}
            />
          </div>
        </div>

        <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-text-subtle bg-canvas-base">
                <SortHeader label="Member" sortKey="name" active={sortKey} dir={sortDir} onSort={changeSort} />
                <th className="px-4 py-2.5 uppercase tracking-wide font-bold text-[11px] whitespace-nowrap">Email</th>
                <SortHeader label="Joined" sortKey="joined" active={sortKey} dir={sortDir} onSort={changeSort} />
                <SortHeader label="Assigned" sortKey="assigned" active={sortKey} dir={sortDir} onSort={changeSort} align="right" />
                <SortHeader label="Open" sortKey="open" active={sortKey} dir={sortDir} onSort={changeSort} align="right" />
                <SortHeader label="Solved" sortKey="solved" active={sortKey} dir={sortDir} onSort={changeSort} align="right" />
              </tr>
            </thead>
            <tbody>
              {paging.pageItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-text-secondary">
                    {rows.length === 0 ? 'This project has no members yet.' : 'No members match your search.'}
                  </td>
                </tr>
              ) : (
                paging.pageItems.map(({ user, joinedAt, assigned, open, solved }) => (
                    <tr key={user.id} className="border-t border-border-subtle hover:bg-canvas-base transition-colors">
                      <td className="px-4 py-3">
                        <Link to={`/${user.publicUrl}`} className="flex items-center gap-2.5 min-w-0 hover:text-brand">
                          <Avatar user={user} size={28} />
                          <span className="font-semibold text-text-primary truncate">{user.name}</span>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-text-secondary">
                        <a href={`mailto:${user.email}`} className="hover:text-brand hover:underline">
                          {user.email}
                        </a>
                      </td>
                      <td className="px-4 py-3 text-text-secondary whitespace-nowrap">
                        {joinedAt ? formatDate(joinedAt) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-text-primary">{assigned}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-text-primary">{open}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-heading">{solved}</td>
                    </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={paging.page} pageCount={paging.pageCount} onChange={paging.setPage} />
      </div>
    </div>
  )
}
