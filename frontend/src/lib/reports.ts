import type { Stage, Ticket, TimelineEntry, User } from '../types'

export interface DateRange {
  start: Date
  end: Date
}

export type RangePreset = '7d' | '30d' | '90d' | 'all'

export function rangeFromPreset(preset: RangePreset, now: Date): DateRange {
  if (preset === 'all') {
    return { start: new Date(0), end: now }
  }
  const days = preset === '7d' ? 7 : preset === '30d' ? 30 : 90
  const start = new Date(now)
  start.setDate(start.getDate() - days)
  return { start, end: now }
}

export function getFinalStage(stages: Stage[]): Stage | undefined {
  return [...stages].sort((a, b) => b.order - a.order)[0]
}

/**
 * The ids of every board's last stage — a project's own board and each
 * story's/epic's drill-down board has its own. A task/bug lives on its story's
 * board, so "done" means being in the last stage of *that* board, not in the
 * project's overall last stage. Pass every stage that should count (e.g. one
 * project's, or all of them).
 */
export function buildFinalStageIds(stages: Stage[]): Set<string> {
  const lastByBoard = new Map<string, Stage>()
  for (const s of stages) {
    const board = `${s.projectId}:${s.ownerTicketId ?? ''}`
    const current = lastByBoard.get(board)
    if (!current || s.order > current.order) lastByBoard.set(board, s)
  }
  return new Set(Array.from(lastByBoard.values(), (s) => s.id))
}

/** Releases are milestones, not work that moves across a board, so they never count as open or done. */
export function isWorkItem(ticket: Ticket): boolean {
  return ticket.type !== 'release'
}

/** Share of a project's work items sitting in their board's last stage, 0–100. */
export function completionPercent(tickets: Ticket[], finalStageIds: Set<string>): number {
  const work = tickets.filter(isWorkItem)
  if (work.length === 0) return 0
  const done = work.filter((t) => finalStageIds.has(t.stageId)).length
  return Math.round((done / work.length) * 100)
}

export function getStageEntryTimestamp(ticket: Ticket, timeline: TimelineEntry[]): string {
  const entries = timeline
    .filter((e) => e.ticketId === ticket.id && (e.type === 'stage_change' || e.type === 'created'))
    .sort((a, b) => (b.timestamp > a.timestamp ? 1 : b.timestamp < a.timestamp ? -1 : 0))
  return entries[0]?.timestamp ?? ticket.createdAt
}

// One pass over `timeline` producing each ticket's most recent stage_change/created
// timestamp, so callers that need this for many tickets at once (the aggregators below)
// don't re-scan and re-sort the full timeline array per ticket.
function computeStageEntryMap(tickets: Ticket[], timeline: TimelineEntry[]): Map<string, string> {
  const ticketIds = new Set(tickets.map((t) => t.id))
  const latest = new Map<string, string>()
  for (const e of timeline) {
    if (!ticketIds.has(e.ticketId)) continue
    if (e.type !== 'stage_change' && e.type !== 'created') continue
    const current = latest.get(e.ticketId)
    if (!current || e.timestamp > current) latest.set(e.ticketId, e.timestamp)
  }
  for (const t of tickets) {
    if (!latest.has(t.id)) latest.set(t.id, t.createdAt)
  }
  return latest
}

// ticket.dueDate is stored as the UTC-midnight instant of the picked calendar day
// (new Date('YYYY-MM-DD').toISOString()). Read the encoded calendar date back out and
// treat the due day as ending at 23:59:59.999 in the viewer's local time, so a ticket
// isn't flagged overdue for most of its own due day.
function dueDateEndOfDay(dueDate: string): Date {
  const due = new Date(dueDate)
  return new Date(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate(), 23, 59, 59, 999)
}

export function getCompletionTimestamp(
  ticket: Ticket,
  stages: Stage[],
  timeline: TimelineEntry[],
): string | null {
  const projectStages = stages.filter((s) => s.projectId === ticket.projectId)
  const finalStage = getFinalStage(projectStages)
  if (!finalStage || ticket.stageId !== finalStage.id) return null
  return getStageEntryTimestamp(ticket, timeline)
}

export function isTimestampInRange(timestamp: string, range: DateRange): boolean {
  const t = new Date(timestamp).getTime()
  return t >= range.start.getTime() && t <= range.end.getTime()
}

export function isCompletedInRange(
  ticket: Ticket,
  stages: Stage[],
  timeline: TimelineEntry[],
  range: DateRange,
): boolean {
  const completion = getCompletionTimestamp(ticket, stages, timeline)
  return completion !== null && isTimestampInRange(completion, range)
}

export function cycleTimeDays(ticket: Ticket, completionTimestamp: string): number {
  const created = new Date(ticket.createdAt).getTime()
  const completed = new Date(completionTimestamp).getTime()
  return (completed - created) / (1000 * 60 * 60 * 24)
}

export function businessDaysSince(timestamp: string, now: Date): number {
  const cursor = new Date(timestamp)
  cursor.setHours(0, 0, 0, 0)
  const end = new Date(now)
  end.setHours(0, 0, 0, 0)
  let count = 0
  while (cursor < end) {
    cursor.setDate(cursor.getDate() + 1)
    const day = cursor.getDay()
    if (day !== 0 && day !== 6) count++
  }
  return count
}

export function isOverdue(ticket: Ticket, finalStageId: string | undefined, now: Date): boolean {
  if (!ticket.dueDate) return false
  if (ticket.stageId === finalStageId) return false
  return now.getTime() > dueDateEndOfDay(ticket.dueDate).getTime()
}

export function isStale(
  ticket: Ticket,
  stages: Stage[],
  timeline: TimelineEntry[],
  thresholdBusinessDays: number,
  now: Date,
): boolean {
  const projectStages = stages.filter((s) => s.projectId === ticket.projectId)
  const finalStage = getFinalStage(projectStages)
  if (finalStage && ticket.stageId === finalStage.id) return false
  const enteredAt = getStageEntryTimestamp(ticket, timeline)
  return businessDaysSince(enteredAt, now) >= thresholdBusinessDays
}

export interface DeveloperStat {
  user: User
  completedInRange: number
  assignedByStage: { stageId: string; stageName: string; count: number }[]
  avgCycleTimeDays: number | null
  activityCount: number
}

export function developerStats(
  members: User[],
  tickets: Ticket[],
  stages: Stage[],
  timeline: TimelineEntry[],
  range: DateRange,
): DeveloperStat[] {
  const stageEntryMap = computeStageEntryMap(tickets, timeline)
  const finalStage = getFinalStage(stages)
  const ticketIds = new Set(tickets.map((t) => t.id))

  return members.map((user) => {
    const assignedTickets = tickets.filter((t) => t.assignedToIds.includes(user.id))

    const cycleTimes: number[] = []
    let completedInRange = 0
    for (const t of assignedTickets) {
      if (!finalStage || t.stageId !== finalStage.id) continue
      const completion = stageEntryMap.get(t.id) ?? t.createdAt
      if (isTimestampInRange(completion, range)) {
        completedInRange++
        cycleTimes.push(cycleTimeDays(t, completion))
      }
    }
    const avgCycleTimeDays =
      cycleTimes.length > 0 ? cycleTimes.reduce((a, b) => a + b, 0) / cycleTimes.length : null

    const stageCounts = new Map<string, number>()
    for (const t of assignedTickets) {
      stageCounts.set(t.stageId, (stageCounts.get(t.stageId) ?? 0) + 1)
    }
    const assignedByStage = stages
      .filter((s) => (stageCounts.get(s.id) ?? 0) > 0)
      .sort((a, b) => a.order - b.order)
      .map((s) => ({ stageId: s.id, stageName: s.name, count: stageCounts.get(s.id) ?? 0 }))

    const activityCount = timeline.filter(
      (e) => e.actorId === user.id && ticketIds.has(e.ticketId) && isTimestampInRange(e.timestamp, range),
    ).length

    return {
      user,
      completedInRange,
      assignedByStage,
      avgCycleTimeDays,
      activityCount,
    }
  })
}

export interface ProjectStatsResult {
  createdInRange: number
  completedInRange: number
  stageDistribution: { stageId: string; stageName: string; count: number }[]
  priorityBreakdown: { priority: Ticket['priority']; count: number }[]
  typeBreakdown: { type: Ticket['type']; count: number }[]
}

export function projectStats(
  tickets: Ticket[],
  stages: Stage[],
  range: DateRange,
  timeline: TimelineEntry[],
): ProjectStatsResult {
  const stageEntryMap = computeStageEntryMap(tickets, timeline)
  const finalStage = getFinalStage(stages)

  const createdInRangeTickets = tickets.filter((t) => isTimestampInRange(t.createdAt, range))

  let completedInRange = 0
  for (const t of tickets) {
    if (!finalStage || t.stageId !== finalStage.id) continue
    const completion = stageEntryMap.get(t.id) ?? t.createdAt
    if (isTimestampInRange(completion, range)) completedInRange++
  }

  const stageCounts = new Map<string, number>()
  for (const t of tickets) stageCounts.set(t.stageId, (stageCounts.get(t.stageId) ?? 0) + 1)
  const stageDistribution = [...stages]
    .sort((a, b) => a.order - b.order)
    .map((s) => ({ stageId: s.id, stageName: s.name, count: stageCounts.get(s.id) ?? 0 }))

  const priorities: Ticket['priority'][] = ['High', 'Medium', 'Low']
  const priorityBreakdown = priorities.map((priority) => ({
    priority,
    count: createdInRangeTickets.filter((t) => t.priority === priority).length,
  }))

  const types: Ticket['type'][] = ['epic', 'story', 'task', 'bug']
  const typeBreakdown = types.map((type) => ({
    type,
    count: createdInRangeTickets.filter((t) => t.type === type).length,
  }))

  return {
    createdInRange: createdInRangeTickets.length,
    completedInRange,
    stageDistribution,
    priorityBreakdown,
    typeBreakdown,
  }
}

export interface OverflowRow {
  ticket: Ticket
  overdueDays: number | null
  staleDays: number | null
}

export function overflowRows(
  tickets: Ticket[],
  stages: Stage[],
  timeline: TimelineEntry[],
  thresholdBusinessDays: number,
  now: Date,
): OverflowRow[] {
  const stageEntryMap = computeStageEntryMap(tickets, timeline)
  const finalStageByProject = new Map<string, Stage | undefined>()
  function finalStageFor(projectId: string): Stage | undefined {
    if (!finalStageByProject.has(projectId)) {
      finalStageByProject.set(projectId, getFinalStage(stages.filter((s) => s.projectId === projectId)))
    }
    return finalStageByProject.get(projectId)
  }

  const rows: OverflowRow[] = []
  for (const t of tickets) {
    const finalStage = finalStageFor(t.projectId)
    const overdue = isOverdue(t, finalStage?.id, now)

    const isFinal = finalStage !== undefined && t.stageId === finalStage.id
    const enteredAt = stageEntryMap.get(t.id) ?? t.createdAt
    const staleDaysRaw = businessDaysSince(enteredAt, now)
    const stale = !isFinal && staleDaysRaw >= thresholdBusinessDays

    if (!overdue && !stale) continue

    const overdueDays =
      overdue && t.dueDate
        ? Math.floor((now.getTime() - dueDateEndOfDay(t.dueDate).getTime()) / (1000 * 60 * 60 * 24)) + 1
        : null
    const staleDays = stale ? staleDaysRaw : null

    rows.push({ ticket: t, overdueDays, staleDays })
  }

  return rows.sort((a, b) => {
    const diff = Math.max(b.overdueDays ?? 0, b.staleDays ?? 0) - Math.max(a.overdueDays ?? 0, a.staleDays ?? 0)
    return diff !== 0 ? diff : a.ticket.key.localeCompare(b.ticket.key)
  })
}
