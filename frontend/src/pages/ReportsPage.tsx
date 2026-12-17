import { useMemo, useState } from 'react'
import { useAppStore } from '../store/AppStore'
import { Avatar } from '../components/Avatar'
import { IssueTypeBadge, StagePill } from '../components/Badges'
import { Pagination } from '../components/Pagination'
import { usePagination } from '../hooks/usePagination'
import {
  allUserWorkloads,
  openTicketCountsByProject,
  projectMemberWorkloads,
  type WorkloadData,
  type UserWorkload,
} from '../lib/workload'
import { downloadUserWorkloadPdf } from '../lib/pdf'

type ReportView = 'hub' | 'users' | 'projects'

function MiniStat({ label, value, icon }: { label: string; value: string | number; icon: 'folder' | 'ticket' | 'gauge' }) {
  return (
    <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow px-4 py-3 flex items-center gap-3">
      <div className="w-10 h-10 rounded-md bg-brand/10 text-brand grid place-items-center shrink-0">
        <MiniStatIcon icon={icon} />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-0.5 truncate">{label}</div>
        <div className="text-2xl font-bold text-heading">{value}</div>
      </div>
    </div>
  )
}

function MiniStatIcon({ icon }: { icon: 'folder' | 'ticket' | 'gauge' }) {
  if (icon === 'folder') {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <path d="M2.5 5.5a1.5 1.5 0 0 1 1.5-1.5h3.4l1.6 2h6.5a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5v-8Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    )
  }
  if (icon === 'ticket') {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <path d="M3 7.5a1.5 1.5 0 0 1 1.5-1.5h11a1.5 1.5 0 0 1 1.5 1.5v1a1.5 1.5 0 0 0 0 3v1a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 12.5v-1a1.5 1.5 0 0 0 0-3v-1Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M12 6v8" stroke="currentColor" strokeWidth="1.4" strokeDasharray="1.6 1.6" />
      </svg>
    )
  }
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
      <path d="M3.5 13.5a6.5 6.5 0 1 1 13 0" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M10 13.5l3-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function WorkloadHeaderCells() {
  return (
    <>
      <th className="px-4 py-2.5 text-right">Open story points</th>
      <th className="px-4 py-2.5 text-right">Projects</th>
      <th className="px-4 py-2.5 text-right">Open tickets</th>
    </>
  )
}

function WorkloadValueCells({ w }: { w: UserWorkload }) {
  return (
    <>
      <td className="px-4 py-2.5 text-right font-semibold text-text-primary">{w.openPoints}</td>
      <td className="px-4 py-2.5 text-right text-text-secondary">{w.projectCount}</td>
      <td className="px-4 py-2.5 text-right text-text-secondary">{w.openTicketCount}</td>
    </>
  )
}

export function ReportsPage() {
  const { users, currentUser, projects, tickets, stages } = useAppStore()
  const [view, setView] = useState<ReportView>('hub')
  const [userId, setUserId] = useState<string | null>(null)
  const [projectId, setProjectId] = useState<string | null>(null)

  const data: WorkloadData = useMemo(
    () => ({ users, projects, tickets, stages }),
    [users, projects, tickets, stages],
  )
  const workloads = useMemo(() => {
    const shared = new Set([currentUser.id, ...projects.flatMap((p) => p.memberIds)])
    return allUserWorkloads(data).filter((w) => shared.has(w.user.id))
  }, [data, projects, currentUser.id])
  const openCountByProject = useMemo(() => openTicketCountsByProject(data), [data])

  const selectedWorkload = userId ? workloads.find((w) => w.user.id === userId) ?? null : null
  const selectedProject = projectId ? projects.find((p) => p.id === projectId) ?? null : null
  const memberWorkloads = useMemo(
    () => (projectId ? projectMemberWorkloads(projectId, data) : []),
    [projectId, data],
  )

  const usersPage = usePagination(workloads, 11)
  const projectsPage = usePagination(projects, 11)
  const openTicketsPage = usePagination(selectedWorkload?.openTickets ?? [])
  const activeProjectsPage = usePagination(selectedWorkload?.activeProjects ?? [])
  const memberWorkloadsPage = usePagination(memberWorkloads)

  // One step back at a time: out of a selected user/project first, then out
  // of the users/projects list back to the hub.
  function goBack() {
    if (selectedWorkload) {
      setUserId(null)
    } else if (selectedProject) {
      setProjectId(null)
    } else {
      setView('hub')
    }
  }
  const showBack = view !== 'hub'

  return (
    <div className="h-full flex flex-col">
      <div className="px-4 py-6 sm:px-8 sm:py-8 flex-1 flex flex-col min-h-0 overflow-y-auto">
        <div className="flex items-center gap-2 mb-6">
          {showBack && (
            <button
              onClick={goBack}
              title="Back"
              className="w-8 h-8 shrink-0 grid place-items-center rounded text-text-secondary hover:text-brand hover:bg-canvas-sunken transition-colors"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M13 8H3M7 4L3 8l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
          <h1 className="text-2xl font-bold text-text-primary">Reports</h1>
        </div>

        {view === 'hub' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl">
            <button
              onClick={() => setView('users')}
              className="text-left bg-canvas-surface border border-border-subtle rounded-md card-shadow hover:card-shadow-hover transition-shadow p-5"
            >
              <div className="w-10 h-10 rounded-md bg-brand/10 text-brand grid place-items-center mb-3">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <circle cx="7" cy="6.5" r="2.75" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M2.5 15.5c.6-2.6 2.4-4 4.5-4s3.9 1.4 4.5 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  <circle cx="14" cy="7.5" r="2" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M13.4 11.7c1.9.1 3.4 1.4 4.1 3.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </div>
              <div className="font-semibold text-text-primary mb-1">By person</div>
              <p className="text-xs text-text-secondary">
                Open work for each person you share projects with: story points, projects and tickets.
              </p>
            </button>
            <button
              onClick={() => setView('projects')}
              className="text-left bg-canvas-surface border border-border-subtle rounded-md card-shadow hover:card-shadow-hover transition-shadow p-5"
            >
              <div className="w-10 h-10 rounded-md bg-brand/10 text-brand grid place-items-center mb-3">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <path d="M2.5 5.5a1.5 1.5 0 0 1 1.5-1.5h3.4l1.6 2h6.5a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5v-8Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="font-semibold text-text-primary mb-1">By project</div>
              <p className="text-xs text-text-secondary">
                Pick a project to see how loaded each of its members is.
              </p>
            </button>
          </div>
        )}

        {view === 'users' && !selectedWorkload && (
          <div className="flex-1 flex flex-col min-h-0">
          <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow overflow-auto flex-1">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="bg-canvas-base text-left text-[11px] font-bold uppercase tracking-wide text-text-subtle">
                  <th className="px-4 py-2.5">User</th>
                  <WorkloadHeaderCells />
                </tr>
              </thead>
              <tbody>
                {usersPage.pageItems.map((w) => (
                  <tr
                    key={w.user.id}
                    onClick={() => setUserId(w.user.id)}
                    className="border-t border-border-subtle hover:bg-canvas-base cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Avatar user={w.user} size={26} />
                        <span className="font-medium text-text-primary">{w.user.name}</span>
                      </div>
                    </td>
                    <WorkloadValueCells w={w} />
                  </tr>
                ))}
                {workloads.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-text-secondary">
                      No users found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="mt-auto shrink-0">
            <Pagination page={usersPage.page} pageCount={usersPage.pageCount} onChange={usersPage.setPage} />
          </div>
          </div>
        )}

        {view === 'users' && selectedWorkload && (
          <>
            <div className="flex items-start justify-between gap-3 mb-5">
              <div className="flex items-center gap-3">
                <Avatar user={selectedWorkload.user} size={40} />
                <div>
                  <div className="font-semibold text-text-primary">{selectedWorkload.user.name}</div>
                  <div className="text-xs text-text-subtle">{selectedWorkload.user.email}</div>
                </div>
              </div>
              <button
                onClick={() =>
                  downloadUserWorkloadPdf(selectedWorkload, stages, projects).catch(() =>
                    alert('Failed to generate the PDF.'),
                  )
                }
                className="flex items-center gap-1.5 bg-canvas-surface border border-border-subtle hover:border-brand text-text-secondary hover:text-brand text-sm font-medium rounded-full px-4 py-2 shrink-0"
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path d="M8 2v8M5 7l3 3 3-3M3 13h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Download as PDF
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
              <MiniStat label="Open story points" value={selectedWorkload.openPoints} icon="gauge" />
              <MiniStat label="Active projects" value={selectedWorkload.projectCount} icon="folder" />
              <MiniStat label="Open tickets" value={selectedWorkload.openTicketCount} icon="ticket" />
            </div>

            <div className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-2">
              Active projects ({selectedWorkload.activeProjects.length})
            </div>
            {selectedWorkload.activeProjects.length === 0 ? (
              <p className="text-sm text-text-secondary mb-6">Not a member of any active project.</p>
            ) : (
              <div className="mb-6">
                <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow divide-y divide-border-subtle">
                  {activeProjectsPage.pageItems.map((p) => {
                    const openInProject = selectedWorkload.openTickets.filter((t) => t.projectId === p.id).length
                    return (
                      <div key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                        <div className="w-8 h-8 rounded bg-brand/10 text-brand grid place-items-center font-bold text-xs shrink-0">
                          {p.key.slice(0, 2)}
                        </div>
                        <span className="text-sm font-medium text-text-primary">{p.name}</span>
                        <span className="ml-auto text-xs text-text-subtle">{openInProject} open tickets</span>
                      </div>
                    )
                  })}
                </div>
                <Pagination page={activeProjectsPage.page} pageCount={activeProjectsPage.pageCount} onChange={activeProjectsPage.setPage} />
              </div>
            )}

            <div className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-2">
              Open tickets ({selectedWorkload.openTickets.length})
            </div>
            <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow overflow-x-auto">
              <table className="w-full text-sm min-w-[720px]">
                <thead>
                  <tr className="bg-canvas-base text-left text-[11px] font-bold uppercase tracking-wide text-text-subtle">
                    <th className="px-4 py-2.5">Key</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Title</th>
                    <th className="px-4 py-2.5">Project</th>
                    <th className="px-4 py-2.5">Stage</th>
                    <th className="px-4 py-2.5 text-right">Story points</th>
                  </tr>
                </thead>
                <tbody>
                  {openTicketsPage.pageItems.map((t) => {
                    const stage = stages.find((s) => s.id === t.stageId)
                    const proj = projects.find((p) => p.id === t.projectId)
                    return (
                      <tr key={t.id} className="border-t border-border-subtle">
                        <td className="px-4 py-2.5 font-mono text-xs text-text-subtle">{t.key}</td>
                        <td className="px-4 py-2.5">
                          <IssueTypeBadge type={t.type} />
                        </td>
                        <td className="px-4 py-2.5 text-text-primary">{t.title}</td>
                        <td className="px-4 py-2.5 text-text-secondary">{proj?.name ?? '—'}</td>
                        <td className="px-4 py-2.5">{stage && <StagePill name={stage.name} />}</td>
                        <td className="px-4 py-2.5 text-right text-text-secondary">{t.storyPoints ?? '—'}</td>
                      </tr>
                    )
                  })}
                  {selectedWorkload.openTickets.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-text-secondary">
                        No open tickets assigned to {selectedWorkload.user.name}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination page={openTicketsPage.page} pageCount={openTicketsPage.pageCount} onChange={openTicketsPage.setPage} />
          </>
        )}

        {view === 'projects' && !selectedProject && (
          <div className="flex-1 flex flex-col min-h-0">
          <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow overflow-auto flex-1">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="bg-canvas-base text-left text-[11px] font-bold uppercase tracking-wide text-text-subtle">
                  <th className="px-4 py-2.5">Project</th>
                  <th className="px-4 py-2.5">Key</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Members</th>
                  <th className="px-4 py-2.5 text-right">Open tickets</th>
                </tr>
              </thead>
              <tbody>
                {projectsPage.pageItems.map((p) => {
                  const openCount = openCountByProject.get(p.id) ?? 0
                  return (
                    <tr
                      key={p.id}
                      onClick={() => setProjectId(p.id)}
                      className="border-t border-border-subtle hover:bg-canvas-base cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded bg-brand/10 text-brand grid place-items-center font-bold text-[10px] shrink-0">
                            {p.key.slice(0, 2)}
                          </div>
                          <span className="font-medium text-text-primary">{p.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-text-subtle">{p.key}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wide rounded-full px-2.5 py-1 ${
                            p.status === 'active'
                              ? 'text-status-done-text bg-status-done-bg'
                              : 'text-text-subtle bg-canvas-sunken'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right text-text-secondary">{p.memberIds.length}</td>
                      <td className="px-4 py-2.5 text-right text-text-secondary">{openCount}</td>
                    </tr>
                  )
                })}
                {projects.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-text-secondary">
                      No projects found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="mt-auto shrink-0">
            <Pagination page={projectsPage.page} pageCount={projectsPage.pageCount} onChange={projectsPage.setPage} />
          </div>
          </div>
        )}

        {view === 'projects' && selectedProject && (
          <>
            <p className="text-xs text-text-subtle mb-3">
              These totals cover every project you share with each person, not only {selectedProject.name}, so you can see who is busy
              elsewhere.
            </p>
            <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow overflow-x-auto">
              <table className="w-full text-sm min-w-[640px]">
                <thead>
                  <tr className="bg-canvas-base text-left text-[11px] font-bold uppercase tracking-wide text-text-subtle">
                    <th className="px-4 py-2.5">Member</th>
                    <WorkloadHeaderCells />
                  </tr>
                </thead>
                <tbody>
                  {memberWorkloadsPage.pageItems.map((w) => (
                    <tr
                      key={w.user.id}
                      onClick={() => {
                        setView('users')
                        setProjectId(null)
                        setUserId(w.user.id)
                      }}
                      className="border-t border-border-subtle hover:bg-canvas-base cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <Avatar user={w.user} size={26} />
                          <span className="font-medium text-text-primary">{w.user.name}</span>
                        </div>
                      </td>
                      <WorkloadValueCells w={w} />
                    </tr>
                  ))}
                  {memberWorkloads.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-text-secondary">
                        No members on this project.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination page={memberWorkloadsPage.page} pageCount={memberWorkloadsPage.pageCount} onChange={memberWorkloadsPage.setPage} />
          </>
        )}
      </div>
    </div>
  )
}
