import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAppStore } from '../store/AppStore'
import { Avatar } from '../components/Avatar'
import { KpiCard } from '../components/KpiCard'
import { NewProjectModal } from '../components/NewProjectModal'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { FilterDropdown } from '../components/FilterDropdown'
import { SortControl } from '../components/SortControl'
import { Pagination } from '../components/Pagination'
import { IconArchive, IconBoard, IconReopen } from '../components/ActionIcons'
import { buildFinalStageIds, completionPercent, isWorkItem } from '../lib/reports'
import type { User } from '../types'

type StatusFilter = 'all' | 'active' | 'archived'
type SortKey = 'createdAt' | 'name' | 'tickets' | 'completion'
type SortDir = 'asc' | 'desc'
const SORT_KEY_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'createdAt', label: 'Created' },
  { value: 'name', label: 'Name' },
  { value: 'tickets', label: 'Tickets' },
  { value: 'completion', label: 'Completion' },
]
const PAGE_SIZE = 10
// Must match the `zoom` value on html in index.css. Chrome re-multiplies a
// fixed-position element's top/left by any ancestor zoom at render time, but
// getBoundingClientRect() already returns post-zoom coordinates — so values
// measured from it have to be divided by this factor before being applied as
// inline top/left, or the menu renders offset toward the top-left corner.
const PAGE_ZOOM = 0.9

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function ProjectListPage() {
  const {
    projects: allProjects,
    tickets,
    stages,
    users,
    currentUser,
    setProjectStatus,
    getProjectPath,
  } = useAppStore()
  const [creatingProject, setCreatingProject] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active')
  // The page opens on Active without it counting as a chosen filter; once the user picks a
  // status (from a KPI or the dropdown) the pill highlights like any other active filter.
  const [statusChosen, setStatusChosen] = useState(false)
  function chooseStatus(value: StatusFilter) {
    setStatusChosen(true)
    changeFilter(setStatusFilter, value)
  }
  const [sortKey, setSortKey] = useState<SortKey>('createdAt')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [page, setPage] = useState(1)
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [menuAnchor, setMenuAnchor] = useState<{ top: number; left: number } | null>(null)
  const [confirmAction, setConfirmAction] = useState<{
    title: string
    message?: string
    danger?: boolean
    onConfirm: () => void
  } | null>(null)
  const navigate = useNavigate()

  // Every board's last stage: a task is "done" in its own story's board, not
  // in the project's overall last stage.
  const finalStageIds = useMemo(() => buildFinalStageIds(stages), [stages])

  const rows = useMemo(() => {
    return allProjects.map((p) => {
      const projectTickets = tickets.filter((t) => t.projectId === p.id)
      const members = users.filter((u) => p.memberIds.includes(u.id))
      const workCount = projectTickets.filter(isWorkItem).length
      const percent = completionPercent(projectTickets, finalStageIds)
      return { project: p, members, ticketCount: projectTickets.length, workCount, percent }
    })
  }, [allProjects, tickets, finalStageIds, users])

  // The tile opens My Tickets, so it counts what that page lists as still
  // open: my assigned work in active projects, not yet in its board's last stage.
  const myOpen = useMemo(() => {
    const activeIds = new Set(allProjects.filter((p) => p.status === 'active').map((p) => p.id))
    const mine = tickets.filter(
      (t) =>
        isWorkItem(t) &&
        t.assignedToIds.includes(currentUser.id) &&
        activeIds.has(t.projectId) &&
        !finalStageIds.has(t.stageId),
    )
    return { count: mine.length, projectCount: new Set(mine.map((t) => t.projectId)).size }
  }, [allProjects, tickets, currentUser.id, finalStageIds])

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows
      .filter(({ project }) => {
        if (statusFilter !== 'all' && project.status !== statusFilter) return false
        if (q && !project.name.toLowerCase().includes(q) && !project.key.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => {
        const dir = sortDir === 'asc' ? 1 : -1
        switch (sortKey) {
          case 'name':
            return a.project.name.localeCompare(b.project.name) * dir
          case 'tickets':
            return (a.ticketCount - b.ticketCount) * dir
          case 'completion':
            return (a.percent - b.percent) * dir
          case 'createdAt':
          default:
            return a.project.createdAt.localeCompare(b.project.createdAt) * dir
        }
      })
  }, [rows, search, statusFilter, sortKey, sortDir])

  const activeCount = rows.filter((r) => r.project.status === 'active').length
  const archivedCount = rows.filter((r) => r.project.status === 'archived').length
  const rowsWithTickets = rows.filter((r) => r.workCount > 0)
  const avgCompletion =
    rowsWithTickets.length > 0
      ? Math.round(rowsWithTickets.reduce((sum, r) => sum + r.percent, 0) / rowsWithTickets.length)
      : 0

  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageRows = filteredRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  function changeFilter<T>(setter: (v: T) => void, value: T) {
    setter(value)
    setPage(1)
  }

  function exportCsv() {
    const header = ['Project', 'Key', 'Members', 'Tickets', 'Completion %', 'Status', 'Created']
    const lines = filteredRows.map(({ project, members, ticketCount, percent }) =>
      [
        project.name,
        project.key,
        members.map((m) => m.name).join('; '),
        String(ticketCount),
        String(percent),
        project.status,
        formatDate(project.createdAt),
      ]
        .map((v) => `"${v.replace(/"/g, '""')}"`)
        .join(','),
    )
    const csv = [header.join(','), ...lines].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'projects.csv'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-1">
          <div>
            <h1 className="text-2xl font-bold text-text-primary">Projects</h1>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={exportCsv}
              className="flex items-center gap-1.5 bg-canvas-surface border border-border-subtle hover:border-brand text-text-secondary hover:text-brand text-sm font-medium rounded-full px-4 py-2"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <path d="M8 2v8M5 7l3 3 3-3M3 13h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Export CSV
            </button>
            <button
              onClick={() => setCreatingProject(true)}
              className="flex items-center gap-1.5 bg-brand hover:bg-brand-hover text-on-brand text-sm font-medium rounded-full px-4 py-2"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              Create project
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 my-6">
          <KpiCard
            label="Active projects"
            value={activeCount}
            sub={`of ${rows.length} total`}
            icon="folder"
            onClick={() => chooseStatus('active')}
            hint="Show only active projects"
          />
          <KpiCard
            label="My active tickets"
            value={myOpen.count}
            sub={`across ${myOpen.projectCount} project${myOpen.projectCount === 1 ? '' : 's'}`}
            icon="ticket"
            to="/my-work"
            hint="Go to My Tickets"
          />
          <KpiCard
            label="Avg. done"
            value={`${avgCompletion}%`}
            sub={`across ${rowsWithTickets.length} project${rowsWithTickets.length === 1 ? '' : 's'}`}
            icon="trend"
            progress={avgCompletion}
            onClick={() => {
              changeFilter(setSortKey, 'completion')
              changeFilter(setSortDir, 'desc')
            }}
            hint="Sort projects by completion, highest first"
          />
          <KpiCard
            label="Archived projects"
            value={archivedCount}
            sub={`of ${rows.length} total`}
            tone="orange"
            icon="flag"
            onClick={() => chooseStatus('archived')}
            hint="Show only archived projects"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-4">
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
              onChange={(e) => changeFilter(setSearch, e.target.value)}
              placeholder="Search projects…"
              className={`h-9 text-sm border rounded-full pl-9 pr-4 w-56 focus:bg-canvas-surface focus:border-focus-ring focus:outline-none ${
                search.trim() ? 'border-brand bg-brand/5 text-brand font-medium' : 'border-border-subtle bg-canvas-surface'
              }`}
            />
          </div>
          <FilterDropdown
            label="Status"
            neutralValue={statusChosen ? 'all' : 'active'}
            value={statusFilter}
            onChange={chooseStatus}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'archived', label: 'Archived' },
              { value: 'all', label: 'All' },
            ]}
          />
          <SortControl
            sortKey={sortKey}
            sortDir={sortDir}
            onKeyChange={(v) => changeFilter(setSortKey, v)}
            onDirChange={(v) => changeFilter(setSortDir, v)}
            options={SORT_KEY_OPTIONS}
          />
        </div>

        <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow overflow-hidden overflow-x-auto">
            <table className="w-full text-sm min-w-[720px]">
              <thead>
                <tr className="bg-canvas-base text-left text-[11px] font-bold uppercase tracking-wide text-text-subtle">
                  <th className="px-4 py-2.5">Project</th>
                  <th className="px-4 py-2.5">Members</th>
                  <th className="px-4 py-2.5 w-64">Tickets/Progress</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Created</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-text-secondary">
                      {rows.length === 0 ? 'No projects yet. Create your first one to get started.' : 'No projects match your filters.'}
                    </td>
                  </tr>
                ) : (
                  pageRows.map(({ project: p, members, ticketCount, percent }) => (
                    <tr
                      key={p.id}
                      onClick={() => navigate(getProjectPath(p.id))}
                      className="border-t border-border-subtle hover:bg-canvas-base cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded bg-brand/10 text-brand grid place-items-center font-bold text-xs shrink-0">
                            {p.key.slice(0, 2)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-text-primary truncate">{p.name}</div>
                            <div className="text-[11px] font-mono text-text-subtle">{p.key}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div onClick={(e) => e.stopPropagation()}>
                          <MemberStack members={members} />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-canvas-sunken overflow-hidden">
                            <div
                              className="h-full rounded-full bg-brand"
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                          <span className="text-xs text-text-secondary shrink-0 w-16 text-right">
                            {ticketCount} / {percent}%
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {p.status === 'archived' ? (
                          <span className="text-[10px] font-bold uppercase tracking-wide text-status-done-text bg-status-done-bg rounded-full px-2.5 py-1">
                            Archived
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold uppercase tracking-wide text-highlight bg-highlight/10 rounded-full px-2.5 py-1">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-text-secondary whitespace-nowrap">{formatDate(p.createdAt)}</td>
                      <td className="px-4 py-3">
                        <div className="relative flex justify-end" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={(e) => {
                              if (openMenuId === p.id) {
                                setOpenMenuId(null)
                                return
                              }
                              const rect = e.currentTarget.getBoundingClientRect()
                              setMenuAnchor({ top: rect.bottom / PAGE_ZOOM + 4, left: rect.right / PAGE_ZOOM - 176 })
                              setOpenMenuId(p.id)
                            }}
                            className="w-7 h-7 rounded grid place-items-center text-text-subtle hover:bg-canvas-sunken hover:text-text-primary transition-colors"
                            title="Actions"
                          >
                            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                              <circle cx="8" cy="3" r="1.4" />
                              <circle cx="8" cy="8" r="1.4" />
                              <circle cx="8" cy="13" r="1.4" />
                            </svg>
                          </button>
                          {openMenuId === p.id && menuAnchor && (
                            <>
                              <div className="fixed inset-0 z-40" onClick={() => setOpenMenuId(null)} />
                              <div
                                className="fixed w-44 bg-canvas-surface rounded-md flyout-shadow border border-border-subtle py-1 z-50"
                                style={{ top: menuAnchor.top, left: menuAnchor.left }}
                              >
                                <Link
                                  to={getProjectPath(p.id, '/board')}
                                  onClick={() => setOpenMenuId(null)}
                                  className="flex items-center gap-2 px-3 py-1.5 text-sm text-text-primary hover:bg-canvas-sunken"
                                >
                                  <IconBoard />
                                  Open board
                                </Link>
                                <button
                                  onClick={() => {
                                    setOpenMenuId(null)
                                    if (p.status === 'archived') {
                                      setProjectStatus(p.id, 'active')
                                    } else {
                                      setConfirmAction({
                                        title: `Archive ${p.name}?`,
                                        danger: true,
                                        onConfirm: () => {
                                          setProjectStatus(p.id, 'archived')
                                          setConfirmAction(null)
                                        },
                                      })
                                    }
                                  }}
                                  className={`w-full flex items-center gap-2 text-left px-3 py-1.5 text-sm hover:bg-canvas-sunken ${
                                    p.status === 'archived' ? 'text-text-primary' : 'text-destructive-text'
                                  }`}
                                >
                                  {p.status === 'archived' ? <IconReopen /> : <IconArchive />}
                                  {p.status === 'archived' ? 'Reopen project' : 'Archive'}
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

        <Pagination
          page={currentPage}
          pageCount={pageCount}
          onChange={setPage}
          summary={
            <>
              Showing {filteredRows.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, filteredRows.length)} of {filteredRows.length}
            </>
          }
        />
      </div>
      {creatingProject && (
        <NewProjectModal
          onClose={() => setCreatingProject(false)}
          onCreated={(project) => {
            setCreatingProject(false)
            // The store's `projects` list hasn't re-rendered into this closure
            // yet, so build the path from the just-created project directly
            // instead of going through getProjectPath (which reads store state).
            navigate(`/project/${project.publicUrl}`)
          }}
        />
      )}
      {confirmAction && (
        <ConfirmDialog
          title={confirmAction.title}
          message={confirmAction.message}
          danger={confirmAction.danger}
          confirmLabel="Archive"
          onConfirm={confirmAction.onConfirm}
          onCancel={() => setConfirmAction(null)}
        />
      )}
    </div>
  )
}

function MemberStack({ members, size = 22 }: { members: User[]; size?: number }) {
  const shown = members.slice(0, 4)
  const rest = members.length - shown.length
  return (
    <div className="flex items-center">
      {shown.map((u, i) => (
        <Link
          key={u.id}
          to={`/${u.publicUrl}`}
          style={{ marginLeft: i === 0 ? 0 : -6 }}
          title={u.name}
          className="rounded-full ring-2 ring-canvas-surface hover:z-10 hover:scale-110 transition-transform"
        >
          <Avatar user={u} size={size} />
        </Link>
      ))}
      {rest > 0 && (
        <div
          className="rounded-full grid place-items-center bg-canvas-sunken text-text-secondary font-semibold ring-2 ring-canvas-surface"
          style={{ width: size, height: size, fontSize: size * 0.35, marginLeft: -6 }}
        >
          +{rest}
        </div>
      )}
    </div>
  )
}
