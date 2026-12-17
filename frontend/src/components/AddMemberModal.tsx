import { useState } from 'react'
import { Avatar } from './Avatar'
import type { User } from '../types'

export function AddMemberModal({
  candidates,
  onAdd,
  onClose,
}: {
  candidates: User[]
  onAdd: (userId: string) => Promise<void> | void
  onClose: () => void
}) {
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<User | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const filtered = candidates.filter((u) => u.name.toLowerCase().includes(search.trim().toLowerCase()))

  async function handleConfirm() {
    if (!selected) return
    setSubmitting(true)
    try {
      await onAdd(selected.id)
      onClose()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to add member.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-overlay px-4" onClick={onClose}>
      <div className="w-full max-w-sm bg-canvas-surface rounded-md flyout-shadow p-5" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-base font-semibold text-text-primary mb-3">Add member</h3>

        {!selected ? (
          <>
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search people…"
              className="w-full h-9 text-sm border border-border-subtle rounded-full px-4 mb-2 focus:border-focus-ring focus:outline-none"
            />
            <div className="max-h-56 overflow-y-auto border border-border-subtle rounded-md divide-y divide-border-subtle">
              {filtered.length === 0 && (
                <p className="p-3 text-sm text-text-subtle">
                  {candidates.length === 0
                    ? 'Nobody else to add yet. People appear here within a minute of signing up.'
                    : 'No matching people.'}
                </p>
              )}
              {filtered.map((u) => (
                <button
                  key={u.id}
                  onClick={() => setSelected(u)}
                  className="w-full flex items-center gap-2 px-3 py-2 hover:bg-canvas-base text-left transition-colors"
                >
                  <Avatar user={u} size={24} />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-text-primary truncate">{u.name}</div>
                    <div className="text-xs text-text-subtle truncate">{u.email}</div>
                  </div>
                </button>
              ))}
            </div>
            <div className="flex justify-end mt-4">
              <button
                onClick={onClose}
                className="text-sm font-medium text-destructive-text border-2 border-destructive-text rounded-full px-4 py-1 hover:bg-destructive-bg transition-colors"
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2.5 mb-4 bg-canvas-base rounded-md p-2.5">
              <Avatar user={selected} size={28} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-text-primary truncate">{selected.name}</div>
                <div className="text-xs text-text-subtle truncate">{selected.email}</div>
              </div>
              <button onClick={() => setSelected(null)} className="text-xs font-medium text-brand hover:underline shrink-0">
                Change
              </button>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={onClose}
                className="text-sm font-medium text-destructive-text border-2 border-destructive-text rounded-full px-4 py-1 hover:bg-destructive-bg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirm}
                disabled={submitting}
                className="text-sm font-medium bg-brand text-on-brand border-2 border-transparent rounded-full px-4 py-1 disabled:opacity-40 hover:bg-brand-hover"
              >
                {submitting ? 'Adding…' : 'Add member'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
