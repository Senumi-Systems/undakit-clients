import { updateUser, type User } from '@/lib/api/system'
import { memberErrorMessage } from '@/lib/api/team'

// Built-in role that must never be removed from the signed-in user, so an owner cannot lock themselves out.
const ADMIN_ROLE = 'Administrator'
const CONCURRENCY = 4

export type RoleMode = 'add' | 'remove'

export interface RoleFailure {
  /** User id (the Engine `name`). */
  name: string
  /** Display name for messages: full name, else email. */
  label: string
  message: string
}

export interface RoleResult {
  /** User ids that were updated. */
  changed: string[]
  /** User ids left alone, because they already had the change or are protected. */
  skipped: string[]
  failed: RoleFailure[]
}

export type UpdateRoles = (name: string, data: { roles: string[] }) => Promise<unknown>

export interface ApplyRoleInput {
  users: User[]
  role: string
  mode: RoleMode
  /** Signed-in user's id; their Administrator role is never removed. */
  self?: string
  update?: UpdateRoles
}

// The Engine has no bulk endpoint and updateUser replaces the whole role list, so each person gets
// one update whose roles are their current roles plus or minus this one role.
export async function applyRoleToUsers({ users, role, mode, self, update = updateUser }: ApplyRoleInput): Promise<RoleResult> {
  const result: RoleResult = { changed: [], skipped: [], failed: [] }
  const pending: { user: User; next: string[] }[] = []
  for (const user of users) {
    const next = nextRoles(user, role, mode, self)
    if (next) pending.push({ user, next })
    else result.skipped.push(user.name)
  }

  let cursor = 0
  const worker = async () => {
    while (cursor < pending.length) {
      const item = pending[cursor]
      cursor += 1
      if (!item) return
      try {
        await update(item.user.name, { roles: item.next })
        result.changed.push(item.user.name)
      } catch (err) {
        result.failed.push({ name: item.user.name, label: item.user.full_name || item.user.email, message: memberErrorMessage(err) })
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, pending.length) }, worker))
  return result
}

/** The role list a user should end with, or null when there is nothing to change. */
function nextRoles(user: User, role: string, mode: RoleMode, self?: string): string[] | null {
  const current = user.roles
  if (mode === 'add') return current.includes(role) ? null : [...current, role]
  if (!current.includes(role)) return null
  if (role === ADMIN_ROLE && user.name === self) return null
  return current.filter((r) => r !== role)
}

function plural(count: number) {
  return count === 1 ? 'person' : 'people'
}

/** One sentence for the toast after applyRoleToUsers. */
export function describeRoleResult(result: RoleResult, role: string, mode: RoleMode): string {
  const done = result.changed.length
  const attempted = done + result.failed.length
  if (attempted === 0) {
    if (role === ADMIN_ROLE && mode === 'remove' && result.skipped.length > 0) {
      return `You can't remove ${ADMIN_ROLE} from your own account.`
    }
    return 'No one needed changing.'
  }
  if (result.failed.length === 0) {
    const count = String(done)
    return mode === 'add' ? `Added ${role} to ${count} ${plural(done)}.` : `Removed ${role} from ${count} ${plural(done)}.`
  }
  const first = result.failed[0]
  if (!first) return 'No one needed changing.'
  const more = result.failed.length > 1 ? ` and ${String(result.failed.length - 1)} more` : ''
  const reason = first.message.replace(/[.!?]?$/, '.')
  return `Updated ${String(done)} of ${String(attempted)}. Couldn't update ${first.label}${more}: ${reason}`
}
