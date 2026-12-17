import type { Project, Stage, Ticket, User } from '../types'
import { buildFinalStageIds, isWorkItem } from './reports'

// Workload across all your projects, for the Reports page. These are
// separate from the per-project board report helpers in `reports.ts`.

export interface WorkloadData {
  users: User[]
  projects: Project[]
  tickets: Ticket[]
  stages: Stage[]
}

export interface UserWorkload {
  user: User
  /** Sum of story points on open tickets assigned to the user (null points count as 0). */
  openPoints: number
  /** Number of active projects the user is a member of. */
  projectCount: number
  /** Number of open tickets assigned to the user (on active projects). */
  openTicketCount: number
  /** The open tickets themselves, for detail views. */
  openTickets: Ticket[]
  /** The active projects the user belongs to, for detail views. */
  activeProjects: Project[]
}

interface WorkloadIndex {
  activeProjectIds: Set<string>
  /** Last stage of every board (a task's board is its story's, not the project's). */
  finalStageIds: Set<string>
}

// One pass over projects/stages so per-user aggregation doesn't re-derive the
// final stages for every ticket.
function buildIndex(projects: Project[], stages: Stage[]): WorkloadIndex {
  const activeProjectIds = new Set(projects.filter((p) => p.status === 'active').map((p) => p.id))
  return { activeProjectIds, finalStageIds: buildFinalStageIds(stages) }
}

// Open = a work item on an active project that isn't in its own board's final stage.
function isOpenTicketIndexed(ticket: Ticket, index: WorkloadIndex): boolean {
  if (!index.activeProjectIds.has(ticket.projectId)) return false
  return isWorkItem(ticket) && !index.finalStageIds.has(ticket.stageId)
}

export function isOpenTicket(ticket: Ticket, stages: Stage[], projects: Project[]): boolean {
  return isOpenTicketIndexed(ticket, buildIndex(projects, stages))
}

function workloadForUser(user: User, data: WorkloadData, index: WorkloadIndex): UserWorkload {
  const activeProjects = data.projects.filter(
    (p) => p.status === 'active' && p.memberIds.includes(user.id),
  )
  const openTickets = data.tickets.filter(
    (t) => t.assignedToIds.includes(user.id) && isOpenTicketIndexed(t, index),
  )
  const openPoints = openTickets.reduce((sum, t) => sum + (t.storyPoints ?? 0), 0)
  return {
    user,
    openPoints,
    projectCount: activeProjects.length,
    openTicketCount: openTickets.length,
    openTickets,
    activeProjects,
  }
}

export function userWorkload(userId: string, data: WorkloadData): UserWorkload | null {
  const user = data.users.find((u) => u.id === userId)
  if (!user) return null
  return workloadForUser(user, data, buildIndex(data.projects, data.stages))
}

export function allUserWorkloads(data: WorkloadData): UserWorkload[] {
  const index = buildIndex(data.projects, data.stages)
  return data.users.map((u) => workloadForUser(u, data, index))
}

// Open (not-final-stage) ticket count per active project, for the project-wise
// report table. Finished projects get 0.
export function openTicketCountsByProject(data: WorkloadData): Map<string, number> {
  const index = buildIndex(data.projects, data.stages)
  const counts = new Map<string, number>()
  for (const t of data.tickets) {
    if (!isOpenTicketIndexed(t, index)) continue
    counts.set(t.projectId, (counts.get(t.projectId) ?? 0) + 1)
  }
  return counts
}

// Workloads for the members of one project, counting their other projects too, to show if
// someone on this project is loaded elsewhere.
export function projectMemberWorkloads(projectId: string, data: WorkloadData): UserWorkload[] {
  const project = data.projects.find((p) => p.id === projectId)
  if (!project) return []
  const index = buildIndex(data.projects, data.stages)
  return data.users
    .filter((u) => project.memberIds.includes(u.id))
    .map((u) => workloadForUser(u, data, index))
}

export interface UserKpis {
  /** Open tickets assigned to the user. */
  open: number
  /** Assigned tickets sitting in their project's final stage. */
  completed: number
  /** Open tickets whose due date has passed. */
  overdue: number
  /** Open tickets due within the next 7 days (including today). */
  dueSoon: number
  /** Story points on open tickets (null points count as 0). */
  openPoints: number
  /** Active projects the user belongs to. */
  activeProjects: number
}

const DAY_MS = 86400000

// Personal KPIs for the profile page. Releases are milestones rather than
// work items, so they're left out of every count.
export function userKpis(userId: string, data: WorkloadData, now: number = Date.now()): UserKpis {
  const index = buildIndex(data.projects, data.stages)
  const startOfToday = new Date(now).setHours(0, 0, 0, 0)
  const soonCutoff = startOfToday + 8 * DAY_MS
  const mine = data.tickets.filter((t) => t.type !== 'release' && t.assignedToIds.includes(userId))

  const kpis: UserKpis = {
    open: 0,
    completed: 0,
    overdue: 0,
    dueSoon: 0,
    openPoints: 0,
    activeProjects: data.projects.filter((p) => p.status === 'active' && p.memberIds.includes(userId)).length,
  }
  for (const t of mine) {
    if (index.finalStageIds.has(t.stageId)) kpis.completed++
    if (!isOpenTicketIndexed(t, index)) continue
    kpis.open++
    kpis.openPoints += t.storyPoints ?? 0
    if (!t.dueDate) continue
    const due = new Date(t.dueDate).getTime()
    if (due < startOfToday) kpis.overdue++
    else if (due < soonCutoff) kpis.dueSoon++
  }
  return kpis
}
