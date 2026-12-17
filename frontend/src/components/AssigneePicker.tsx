import { CheckboxList } from './CheckboxList'
import { Avatar } from './Avatar'
import type { User } from '../types'

export function AssigneePicker({
  members,
  selectedIds,
  onToggle,
}: {
  members: User[]
  selectedIds: string[]
  onToggle: (userId: string) => void
}) {
  return (
    <CheckboxList
      searchable
      searchPlaceholder="Search people…"
      emptyMessage="No project members."
      triggerPlaceholder="Assign people…"
      selectedIds={selectedIds}
      onToggle={onToggle}
      options={members.map((u) => ({
        value: u.id,
        label: u.name,
        pill: (
          <>
            <Avatar user={u} size={16} />
            {u.name}
          </>
        ),
        content: (
          <>
            <Avatar user={u} size={20} />
            <span className="min-w-0">
              <span className="block text-text-primary truncate">{u.name}</span>
              <span className="block text-[11px] text-text-subtle truncate">{u.email}</span>
            </span>
          </>
        ),
      }))}
    />
  )
}
