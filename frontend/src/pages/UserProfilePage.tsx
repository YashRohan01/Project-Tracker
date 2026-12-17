import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useAppStore } from '../store/AppStore'
import { Avatar } from '../components/Avatar'
import { IssueTypeBadge, PriorityBadge } from '../components/Badges'
import { Pagination } from '../components/Pagination'
import { usePagination } from '../hooks/usePagination'
import { userKpis } from '../lib/workload'
import { KpiCard } from '../components/KpiCard'

export function UserProfilePage() {
  const { publicUrl } = useParams()
  const navigate = useNavigate()
  const { users, projects: allProjects, tickets, stages, currentUser, getProjectPath } = useAppStore()

  const user = publicUrl ? users.find((u) => u.publicUrl === publicUrl) : undefined
  const isSelf = user?.id === currentUser.id
  const projects = user ? allProjects.filter((p) => p.memberIds.includes(user.id)) : []
  const projectsPage = usePagination(projects)

  if (!user) return <Navigate to="/" replace />

  const visibleProjectIds = new Set(projects.map((p) => p.id))
  const reportedTickets = tickets.filter((t) => t.reporterId === user.id && visibleProjectIds.has(t.projectId))
  const assignedTickets = tickets.filter((t) => t.assignedToIds.includes(user.id) && visibleProjectIds.has(t.projectId))

  const kpis = userKpis(user.id, {
    users,
    projects,
    stages,
    tickets: tickets.filter((t) => visibleProjectIds.has(t.projectId)),
  })

  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 py-6 sm:px-8 sm:py-8">
        <div className="flex items-center gap-4 mb-6 flex-wrap">
          <button
            onClick={() => navigate(-1)}
            title="Back"
            className="w-8 h-8 shrink-0 grid place-items-center rounded text-text-secondary hover:text-brand hover:bg-canvas-sunken transition-colors"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M13 8H3M7 4L3 8l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <Avatar user={user} size={56} />
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-text-primary truncate">{user.name}</h1>
            <p className="text-sm text-text-secondary truncate">{user.email}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 mb-6">
          <KpiCard layout="inline" label="Open tickets" value={kpis.open} icon="ticket" hint="Assigned, not yet done" />
          <KpiCard layout="inline" label="Overdue" value={kpis.overdue} icon="clock" tone="red" hint="Open and past due" />
          <KpiCard layout="inline" label="Due in 7 days" value={kpis.dueSoon} icon="calendar" tone="orange" hint="Open, due within the next week" />
          <KpiCard layout="inline" label="Completed" value={kpis.completed} icon="check" hint="Assigned tickets in a final stage" />
          <KpiCard layout="inline" label="Open story points" value={kpis.openPoints} icon="gauge" hint="Story points on open work" />
          <KpiCard layout="inline" label="Projects" value={kpis.activeProjects} icon="folder" hint="Active projects" />
        </div>

        <div className="mb-6">
          <h2 className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-2">
            Projects ({projects.length})
          </h2>
          {projects.length === 0 ? (
            <p className="text-sm text-text-secondary">
              {isSelf ? "You aren't a member of any project yet." : "You don't share any projects with this person."}
            </p>
          ) : (
            <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow divide-y divide-border-subtle">
              {projectsPage.pageItems.map((p) => (
                <Link
                  key={p.id}
                  to={getProjectPath(p.id, '/board')}
                  className="flex items-center gap-3 px-4 py-2.5 hover:bg-canvas-base transition-colors"
                >
                  <div className="w-8 h-8 rounded bg-brand/10 text-brand grid place-items-center font-bold text-xs shrink-0">
                    {p.key.slice(0, 2)}
                  </div>
                  <span className="text-sm font-medium text-text-primary">{p.name}</span>
                </Link>
              ))}
            </div>
          )}
          <Pagination page={projectsPage.page} pageCount={projectsPage.pageCount} onChange={projectsPage.setPage} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <h2 className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-2">
              Reported ({reportedTickets.length})
            </h2>
            <TicketMiniList tickets={reportedTickets} />
          </div>
          <div>
            <h2 className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-2">
              Assigned ({assignedTickets.length})
            </h2>
            <TicketMiniList tickets={assignedTickets} />
          </div>
        </div>
      </div>
    </div>
  )
}

function TicketMiniList({ tickets }: { tickets: ReturnType<typeof useAppStore>['tickets'] }) {
  const { pageItems, page, pageCount, setPage } = usePagination(tickets)
  if (tickets.length === 0) {
    return <p className="text-sm text-text-secondary">None.</p>
  }
  return (
    <div>
      <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow divide-y divide-border-subtle">
        {pageItems.map((t) => (
          <div key={t.id} className="flex items-center gap-2 px-3 py-2 text-sm">
            <IssueTypeBadge type={t.type} />
            <span className="font-mono text-xs text-text-subtle shrink-0">{t.key}</span>
            <span className="text-text-primary truncate flex-1">{t.title}</span>
            <PriorityBadge priority={t.priority} />
          </div>
        ))}
      </div>
      <Pagination page={page} pageCount={pageCount} onChange={setPage} />
    </div>
  )
}
