import { useState } from 'react'
import type { Stage, Ticket, TimelineEntry, User } from '../types'
import { rangeFromPreset, type DateRange } from '../lib/reports'
import { DateRangeControl } from './reports/DateRangeControl'
import { DeveloperReportTab } from './reports/DeveloperReportTab'
import { ProjectReportTab } from './reports/ProjectReportTab'
import { OverflowReportTab } from './reports/OverflowReportTab'

type ReportTab = 'developer' | 'project' | 'overflow'

const tabs: { value: ReportTab; label: string }[] = [
  { value: 'developer', label: 'Developer' },
  { value: 'project', label: 'Project' },
  { value: 'overflow', label: 'Overflow & Overdue' },
]

export function ProjectReportsView({
  tickets,
  stages,
  members,
  timeline,
  onOpenTicket,
}: {
  tickets: Ticket[]
  stages: Stage[]
  members: User[]
  timeline: TimelineEntry[]
  onOpenTicket: (id: string) => void
}) {
  const [tab, setTab] = useState<ReportTab>('developer')
  const [range, setRange] = useState<DateRange>(() => rangeFromPreset('30d', new Date()))

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="h-8 flex items-center border border-border-subtle rounded-full overflow-hidden shrink-0">
          {tabs.map((t) => (
            <button
              key={t.value}
              onClick={() => setTab(t.value)}
              className={`h-full px-3 text-sm font-medium transition-colors ${
                tab === t.value ? 'bg-brand text-on-brand' : 'text-text-secondary hover:bg-canvas-sunken'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab !== 'overflow' && <DateRangeControl range={range} onChange={setRange} />}
      </div>

      {tab === 'developer' && (
        <DeveloperReportTab members={members} tickets={tickets} stages={stages} timeline={timeline} range={range} />
      )}
      {tab === 'project' && <ProjectReportTab tickets={tickets} stages={stages} timeline={timeline} range={range} />}
      {tab === 'overflow' && (
        <OverflowReportTab tickets={tickets} stages={stages} timeline={timeline} onOpenTicket={onOpenTicket} />
      )}
    </div>
  )
}
