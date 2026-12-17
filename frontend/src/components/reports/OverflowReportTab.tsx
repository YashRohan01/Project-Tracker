import { useState } from 'react'
import { overflowRows } from '../../lib/reports'
import type { Stage, Ticket, TimelineEntry } from '../../types'
import { IssueTypeBadge } from '../Badges'
import { Pagination } from '../Pagination'
import { usePagination } from '../../hooks/usePagination'

export function OverflowReportTab({
  tickets,
  stages,
  timeline,
  onOpenTicket,
}: {
  tickets: Ticket[]
  stages: Stage[]
  timeline: TimelineEntry[]
  onOpenTicket: (id: string) => void
}) {
  const [threshold, setThreshold] = useState(5)
  const rows = overflowRows(tickets, stages, timeline, threshold, new Date())
  const { pageItems, page, pageCount, setPage } = usePagination(rows)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 text-sm">
        <span className="text-text-secondary">Stale after</span>
        <input
          type="number"
          min={1}
          value={threshold}
          onChange={(e) => setThreshold(Math.max(1, Number(e.target.value) || 1))}
          className="h-8 w-16 text-sm border border-border-subtle rounded px-2 text-center"
        />
        <span className="text-text-secondary">business days</span>
      </div>

      <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <thead>
            <tr className="bg-canvas-base text-left text-[11px] font-bold uppercase tracking-wide text-text-subtle">
              <th className="px-4 py-2.5">Key</th>
              <th className="px-4 py-2.5">Type</th>
              <th className="px-4 py-2.5">Title</th>
              <th className="px-4 py-2.5">Reason</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map(({ ticket, overdueDays, staleDays }) => (
              <tr
                key={ticket.id}
                onClick={() => onOpenTicket(ticket.id)}
                className="border-t border-border-subtle hover:bg-canvas-base cursor-pointer transition-colors"
              >
                <td className="px-4 py-2.5 font-mono text-xs text-text-subtle whitespace-nowrap">{ticket.key}</td>
                <td className="px-4 py-2.5">
                  <IssueTypeBadge type={ticket.type} />
                </td>
                <td className="px-4 py-2.5 text-text-primary font-medium">{ticket.title}</td>
                <td className="px-4 py-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {overdueDays !== null && (
                      <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide bg-status-blocked-bg text-status-blocked-text">
                        Overdue {overdueDays}d
                      </span>
                    )}
                    {staleDays !== null && (
                      <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide bg-status-review-bg text-status-review-text">
                        Stale {staleDays}d
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-text-secondary">
                  Nothing overdue or stale right now.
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
