import { useCallback, useSyncExternalStore } from 'react'
import { useAppStore } from '../store/AppStore'

export type TicketViewMode = 'fullscreen' | 'side'

export const DEFAULT_TICKET_VIEW: TicketViewMode = 'fullscreen'

const EVENT = 'lanework:preferences-changed'

function storageKey(userId: string) {
  return `lanework.ticketView.${userId || 'anon'}`
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function useTicketViewMode(): [TicketViewMode, (mode: TicketViewMode) => void] {
  const { currentUser } = useAppStore()
  const key = storageKey(currentUser.id)

  const mode = useSyncExternalStore(subscribe, () => {
    const stored = localStorage.getItem(key)
    return stored === 'side' || stored === 'fullscreen' ? stored : DEFAULT_TICKET_VIEW
  })

  const setMode = useCallback(
    (next: TicketViewMode) => {
      localStorage.setItem(key, next)
      window.dispatchEvent(new Event(EVENT))
    },
    [key],
  )

  return [mode, setMode]
}
