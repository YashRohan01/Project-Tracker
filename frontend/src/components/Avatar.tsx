import type { User } from '../types'

function initials(name: string) {
  return name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

export function Avatar({ user, size = 24, ring = false }: { user?: User; size?: number; ring?: boolean }) {
  if (!user) {
    return (
      <div
        className="rounded-full grid place-items-center bg-canvas-sunken text-text-subtle border border-dashed border-border-bold"
        style={{ width: size, height: size, fontSize: size * 0.4 }}
        title="Unassigned"
      >
        ?
      </div>
    )
  }
  return (
    <div
      className={`rounded-full grid place-items-center text-white font-semibold shrink-0 ${ring ? 'ring-2 ring-canvas-surface' : ''}`}
      style={{ width: size, height: size, fontSize: size * 0.4, background: user.avatarColor }}
      title={user.name}
    >
      {initials(user.name)}
    </div>
  )
}

export function AvatarStack({ userList, size = 24 }: { userList: User[]; size?: number }) {
  const shown = userList.slice(0, 4)
  const rest = userList.length - shown.length
  return (
    <div className="flex items-center">
      {shown.map((u, i) => (
        <div key={u.id} style={{ marginLeft: i === 0 ? 0 : -6 }}>
          <Avatar user={u} size={size} ring />
        </div>
      ))}
      {rest > 0 && (
        <div
          className="rounded-full grid place-items-center bg-canvas-sunken text-text-secondary font-semibold ring-2 ring-canvas-surface"
          style={{ width: size, height: size, fontSize: size * 0.35, marginLeft: -6 }}
        >
          +{rest}
        </div>
      )}
    </div>
  )
}
