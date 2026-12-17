import type { RadioOption } from '../components/RadioList'
import type { Ticket } from '../types'

/** A ticket as a picker option: shown by its title once picked, listed with its key, and findable by either. */
export function ticketOption(t: Ticket): RadioOption {
  return {
    value: t.id,
    label: t.title,
    ticketKey: t.key,
    content: (
      <>
        <span className="font-mono text-xs text-text-subtle shrink-0">{t.key}</span>
        <span className="text-text-primary truncate">{t.title}</span>
      </>
    ),
  }
}
