import { Avatar } from './Avatar'
import { RadioList } from './RadioList'
import type { User } from '../types'

export function MemberRadioList({
  name,
  members,
  value,
  onChange,
  allowNone = true,
}: {
  name: string
  members: User[]
  value: string
  onChange: (userId: string) => void
  allowNone?: boolean
}) {
  return (
    <RadioList
      name={name}
      value={value}
      onChange={onChange}
      allowNone={allowNone}
      emptyMessage="No project members."
      searchable
      searchPlaceholder="Search people…"
      options={members.map((u) => ({
        value: u.id,
        label: u.name,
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
