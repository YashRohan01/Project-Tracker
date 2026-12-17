import { useCallback, useMemo } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import type { Ticket } from '../types'

/** Set on the history entry that opening a ticket creates, so closing the ticket knows it can step back. */
const OPENED_HERE = 'ticketOpenedHere'

/**
 * Which ticket's detail view is open, kept in the URL (`?ticket=CRM-34`) so a
 * ticket link opens it directly and a refresh keeps it open.
 *
 * Opening a ticket *adds* a history entry, so the browser's Back button closes
 * it and returns to the board you were on, instead of skipping past the board.
 * Closing it from the UI (the X, Esc) steps back the same way, so Back and Close
 * agree; a ticket that was opened straight from a link has no earlier board
 * entry to return to, so there it just drops `?ticket=` from the URL.
 *
 * `projectId` limits the lookup to one project's tickets (ticket keys are unique
 * per project).
 */
export function useOpenTicketParam(tickets: Ticket[], projectId?: string) {
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()

  const key = searchParams.get('ticket')
  const openTicketId = useMemo(
    () => (key ? (tickets.find((t) => t.key === key && (!projectId || t.projectId === projectId))?.id ?? null) : null),
    [tickets, key, projectId],
  )
  const openedHere = Boolean((location.state as Record<string, unknown> | null)?.[OPENED_HERE])

  const setOpenTicketId = useCallback(
    (id: string | null) => {
      if (id) {
        const ticket = tickets.find((t) => t.id === id)
        if (!ticket) return
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev)
            next.set('ticket', ticket.key)
            return next
          },
          { state: { [OPENED_HERE]: true } },
        )
      } else if (openedHere) {
        navigate(-1)
      } else {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev)
            next.delete('ticket')
            return next
          },
          { replace: true, state: location.state },
        )
      }
    },
    [tickets, openedHere, navigate, setSearchParams, location.state],
  )

  return [openTicketId, setOpenTicketId] as const
}
