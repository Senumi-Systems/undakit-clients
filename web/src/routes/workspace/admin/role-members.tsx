import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { UserMinus, UserPlus } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { IconButton } from '@/components/ui/icon-button'
import { Input } from '@/components/ui/input'
import { Popover } from '@/components/ui/popover'
import { toast } from '@/components/ui/toast'
import type { User } from '@/lib/api/system'
import { applyRoleToUsers, describeRoleResult } from '@/lib/bulk-roles'

/** Above this many candidates the add picker gets a filter box. */
const FILTER_THRESHOLD = 8

const personLabel = (user: User) => user.full_name || user.email

export interface RoleMembersProps {
  role: string
  users: User[] | undefined
  /** Administrator lists its members but cannot change them here. */
  readOnly: boolean
  /** Signed-in user's id, so Administrator is never removed from them. */
  self?: string
}

/** Members of an expanded role: who has it, remove one, or add people who do not yet have it. */
export function RoleMembers({ role, users, readOnly, self }: Readonly<RoleMembersProps>) {
  const queryClient = useQueryClient()
  const members = (users ?? []).filter((user) => user.roles.includes(role))

  const applyChange = async (targets: User[], mode: 'add' | 'remove') => {
    const result = await applyRoleToUsers({ users: targets, role, mode, self })
    toast.show({ message: describeRoleResult(result, role, mode) })
    await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
    return result
  }

  return (
    <div role="group" aria-label={`Members of ${role}`} className="border-b border-ws-line px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Members ({members.length})</p>
        {!readOnly && <AddPeople role={role} candidates={(users ?? []).filter((user) => !user.roles.includes(role))} onAdd={(picked) => applyChange(picked, 'add')} />}
      </div>
      {members.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No one has this role yet.</p>
      ) : (
        <ul className="mt-2 divide-y">
          {members.map((user) => (
            <li key={user.name} className="flex items-center gap-3 py-2">
              <Avatar name={personLabel(user)} size={24} self={user.name === self} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{personLabel(user)}</span>
              {!readOnly && (
                <IconButton label={`Remove ${personLabel(user)} from ${role}`} icon={<UserMinus />} iconSize={16} onClick={() => { void applyChange([user], 'remove') }} />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function AddPeople({ role, candidates, onAdd }: Readonly<{ role: string; candidates: User[]; onAdd: (picked: User[]) => Promise<unknown> }>) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(() => new Set())
  const [filter, setFilter] = useState('')
  const [busy, setBusy] = useState(false)

  const needle = filter.trim().toLowerCase()
  const shown = candidates.filter((user) => !needle || `${user.full_name} ${user.email}`.toLowerCase().includes(needle))
  const chosen = candidates.filter((user) => picked.has(user.name))

  const toggle = (name: string) => {
    setPicked((current) => {
      const next = new Set(current)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  const add = async () => {
    setBusy(true)
    try {
      await onAdd(chosen)
      setOpen(false)
      setPicked(new Set())
      setFilter('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      kind="panel"
      sheet
      label={`Add people to ${role}`}
      width={360}
      trigger={<Button variant="outline" size="sm" aria-label={`Add people to ${role}`} onClick={() => setOpen(!open)}><UserPlus className="mr-1.5 h-4 w-4" aria-hidden="true" />Add people</Button>}
      footer={
        <Button className="w-full" disabled={busy || chosen.length === 0} onClick={() => { void add() }}>
          {chosen.length > 0 ? `Add ${chosen.length}` : 'Add people'}
        </Button>
      }
    >
      {candidates.length === 0 ? (
        <p className="px-1 py-2 text-sm text-ws-ink-3">Everyone already has this role.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {candidates.length > FILTER_THRESHOLD && (
            <Input type="search" aria-label="Filter people" placeholder="Filter people" value={filter} onChange={(event) => setFilter(event.target.value)} />
          )}
          <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
            {shown.map((user) => (
              <li key={user.name}>
                <Checkbox checked={picked.has(user.name)} onChange={() => toggle(user.name)} className="w-full px-1 py-1.5">
                  {personLabel(user)}
                </Checkbox>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Popover>
  )
}
