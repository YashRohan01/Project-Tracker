import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from './Avatar'
import { AddMemberModal } from './AddMemberModal'
import type { User } from '../types'

export function ProjectPeoplePanel({
  members,
  allUsers,
  onAddMember,
}: {
  members: User[]
  allUsers: User[]
  onAddMember: (userId: string) => Promise<void> | void
}) {
  const [open, setOpen] = useState(false)
  const [showAddModal, setShowAddModal] = useState(false)

  const memberCandidates = allUsers.filter((u) => !members.some((m) => m.id === u.id))

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="h-8 flex items-center gap-1.5 text-sm text-text-secondary hover:text-brand border border-border-subtle rounded-full px-3.5 bg-canvas-surface"
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
          <circle cx="6" cy="5" r="2.3" stroke="currentColor" strokeWidth="1.3" />
          <path d="M2 13c0-2.2 1.8-3.5 4-3.5s4 1.3 4 3.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          <circle cx="11.5" cy="5.5" r="1.8" stroke="currentColor" strokeWidth="1.2" />
          <path d="M9.5 9.8c1.7.2 3 1.4 3 3.2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
        People
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full mt-1 w-64 bg-canvas-surface rounded-md flyout-shadow border border-border-subtle py-1 z-50 max-h-96 overflow-y-auto">
            <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-text-subtle">
              Members ({members.length})
            </div>
            {members.map((u) => (
              <PersonRow key={u.id} user={u} onNavigate={() => setOpen(false)} />
            ))}
            <div className="border-t border-border-subtle mt-1 pt-1.5 px-3 pb-1.5">
              <button
                onClick={() => {
                  setOpen(false)
                  setShowAddModal(true)
                }}
                className="text-xs font-medium text-brand hover:underline"
              >
                + Add member
              </button>
            </div>
          </div>
        </>
      )}
      {showAddModal && (
        <AddMemberModal candidates={memberCandidates} onAdd={onAddMember} onClose={() => setShowAddModal(false)} />
      )}
    </div>
  )
}

function PersonRow({ user, onNavigate }: { user: User; onNavigate: () => void }) {
  return (
    <Link
      to={`/${user.publicUrl}`}
      onClick={onNavigate}
      className="flex items-center gap-2 px-3 py-2 text-left hover:bg-canvas-base transition-colors"
    >
      <Avatar user={user} size={26} />
      <div className="min-w-0">
        <div className="text-sm text-text-primary font-medium truncate">{user.name}</div>
        <div className="text-[11px] text-text-subtle truncate">{user.email}</div>
      </div>
    </Link>
  )
}
