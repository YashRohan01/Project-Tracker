import { developerStats, type DateRange } from '../../lib/reports'
import type { Stage, Ticket, TimelineEntry, User } from '../../types'
import { Avatar } from '../Avatar'
import { Pagination } from '../Pagination'
import { usePagination } from '../../hooks/usePagination'

export function DeveloperReportTab({
  members,
  tickets,
  stages,
  timeline,
  range,
}: {
  members: User[]
  tickets: Ticket[]
  stages: Stage[]
  timeline: TimelineEntry[]
  range: DateRange
}) {
  const stats = developerStats(members, tickets, stages, timeline, range)
  const { pageItems, page, pageCount, setPage } = usePagination(stats)

  return (
    <div>
    <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow overflow-x-auto">
      <table className="w-full text-sm min-w-[640px]">
        <thead>
          <tr className="bg-canvas-base text-left text-[11px] font-bold uppercase tracking-wide text-text-subtle">
            <th className="px-4 py-2.5">Developer</th>
            <th className="px-4 py-2.5">Completed in range</th>
            <th className="px-4 py-2.5">Currently assigned</th>
            <th className="px-4 py-2.5">Avg cycle time</th>
            <th className="px-4 py-2.5">Activity</th>
          </tr>
        </thead>
        <tbody>
          {pageItems.map((s) => (
            <tr key={s.user.id} className="border-t border-border-subtle">
              <td className="px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Avatar user={s.user} size={24} />
                  <span className="font-medium text-text-primary">{s.user.name}</span>
                </div>
              </td>
              <td className="px-4 py-2.5 text-text-primary">{s.completedInRange}</td>
              <td className="px-4 py-2.5">
                {s.assignedByStage.length === 0 ? (
                  <span className="text-text-subtle">—</span>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {s.assignedByStage.map((sb) => (
                      <span
                        key={sb.stageId}
                        className="inline-flex items-center gap-1 rounded bg-canvas-sunken px-1.5 py-0.5 text-[11px] font-medium text-text-secondary"
                      >
                        {sb.stageName}: {sb.count}
                      </span>
                    ))}
                  </div>
                )}
              </td>
              <td className="px-4 py-2.5 text-text-secondary">
                {s.avgCycleTimeDays === null ? '—' : `${s.avgCycleTimeDays.toFixed(1)}d`}
              </td>
              <td className="px-4 py-2.5 text-text-secondary">{s.activityCount}</td>
            </tr>
          ))}
          {stats.length === 0 && (
            <tr>
              <td colSpan={5} className="px-4 py-6 text-center text-text-secondary">
                No project members to report on.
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
