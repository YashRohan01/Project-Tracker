import { CheckboxList } from './CheckboxList'
import type { Ticket } from '../types'

export function TicketPicker({
  candidates,
  selectedIds,
  onToggle,
}: {
  candidates: Ticket[]
  selectedIds: string[]
  onToggle: (ticketId: string) => void
}) {
  return (
    <CheckboxList
      searchable
      searchPlaceholder="Search tickets…"
      emptyMessage="No matching tickets."
      selectedIds={selectedIds}
      onToggle={onToggle}
      options={candidates.map((t) => ({
        value: t.id,
        label: `${t.key} · ${t.title}`,
        ticketKey: t.key,
        content: (
          <>
            <span className="font-mono text-xs text-text-subtle shrink-0">{t.key}</span>
            <span className="text-text-primary truncate">{t.title}</span>
          </>
        ),
      }))}
    />
  )
}
