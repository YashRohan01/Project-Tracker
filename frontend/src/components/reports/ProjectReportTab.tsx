import { projectStats, type DateRange } from '../../lib/reports'
import type { Stage, Ticket, TimelineEntry } from '../../types'
import { IssueTypeBadge, PriorityBadge } from '../Badges'

export function ProjectReportTab({
  tickets,
  stages,
  timeline,
  range,
}: {
  tickets: Ticket[]
  stages: Stage[]
  timeline: TimelineEntry[]
  range: DateRange
}) {
  const stats = projectStats(tickets, stages, range, timeline)
  const maxStageCount = Math.max(1, ...stats.stageDistribution.map((s) => s.count))

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow px-4 py-3">
          <div className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-0.5">
            Created in range
          </div>
          <div className="text-2xl font-bold text-heading">{stats.createdInRange}</div>
        </div>
        <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow px-4 py-3">
          <div className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-0.5">
            Completed in range
          </div>
          <div className="text-2xl font-bold text-heading">{stats.completedInRange}</div>
        </div>
      </div>

      <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow p-4">
        <div className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-3">
          Stage distribution (as of now)
        </div>
        <div className="flex flex-col gap-2">
          {stats.stageDistribution.map((s) => (
            <div key={s.stageId} className="flex items-center gap-2">
              <div className="w-28 shrink-0 text-xs text-text-secondary truncate">{s.stageName}</div>
              <div className="flex-1 h-4 bg-canvas-sunken rounded overflow-hidden">
                <div className="h-full bg-brand" style={{ width: `${(s.count / maxStageCount) * 100}%` }} />
              </div>
              <div className="w-6 text-xs text-text-secondary text-right">{s.count}</div>
            </div>
          ))}
          {stats.stageDistribution.length === 0 && (
            <p className="text-sm text-text-secondary">No stages in this project.</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow p-4">
          <div className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-3">
            Priority breakdown (created in range)
          </div>
          <div className="flex flex-col gap-2">
            {stats.priorityBreakdown.map((p) => (
              <div key={p.priority} className="flex items-center justify-between">
                <PriorityBadge priority={p.priority} />
                <span className="text-sm text-text-secondary">{p.count}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow p-4">
          <div className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-3">
            Type breakdown (created in range)
          </div>
          <div className="flex flex-col gap-2">
            {stats.typeBreakdown.map((t) => (
              <div key={t.type} className="flex items-center justify-between">
                <IssueTypeBadge type={t.type} />
                <span className="text-sm text-text-secondary">{t.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
