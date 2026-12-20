import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Menu } from '@base-ui/react/menu'
import { Loader2, MoreHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { fetchRoles, updateUser } from '@/lib/api/system'
import type { User } from '@/lib/api/system'
import { TeamApiError, assignableRoles, memberErrorMessage, removeMember, removeRetry } from '@/lib/api/team'
import { ErrorNotice } from './TeamInvitations'
import { SelectField } from '@/components/ui/select-field'

type Kind = 'role' | 'disable' | 'enable' | 'remove'
const ITEM = 'flex h-12 cursor-default items-center rounded-md px-3 text-sm outline-none data-highlighted:bg-muted'
const SELECT_CLASS = 'h-12 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50'
const isOwnerRow = (roles: string[]) => roles.some((role) => ['administrator', 'owner'].includes(role.trim().toLowerCase()))

const COPY: Record<Exclude<Kind, 'role'>, { title: string; confirm: string; body: (who: string) => string }> = {
  disable: { title: 'Disable access', confirm: 'Disable access', body: (who) => `${who} loses access immediately and is signed out. Other devices can take up to 30 seconds to notice. You can enable them again later.` },
  enable: { title: 'Enable access', confirm: 'Enable access', body: (who) => `${who} can sign in again with their current role.` },
  remove: { title: 'Remove from team', confirm: 'Remove from team', body: (who) => `${who} loses access to this workspace immediately and no longer belongs to your organisation here. Their past records stay. They can be invited again later.` },
}

/** Per-member actions: a menu plus one confirm dialog. Role and enabled changes go to the Engine; removal goes to Cloud. */
export function MemberActions({ member, isSelf, tenant, onNotice }: { member: User; isSelf: boolean; tenant: string | null; onNotice: (text: string, moveFocus: boolean) => void }) {
  const queryClient = useQueryClient()
  const { data: roles } = useQuery({ queryKey: ['admin', 'roles'], queryFn: fetchRoles })
  const options = assignableRoles(roles)
  const trigger = useRef<HTMLButtonElement>(null)
  const idempotencyKey = useRef('')
  const [kind, setKind] = useState<Kind | null>(null)
  const [role, setRole] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState(false)
  const who = member.full_name || member.email
  if (isSelf) return null // the Engine refuses self-disable and self-demotion; removing yourself is refused by Cloud

  const open = (next: Kind) => {
    idempotencyKey.current = crypto.randomUUID()
    setRole(options.some((o) => o.name === member.roles[0]) ? member.roles[0] : '')
    setError(null); setStatus(''); setPending(false); setKind(next)
  }
  const confirm = async () => {
    if (!kind) return
    setBusy(true); setError(null); setPending(false)
    try {
      let done = ''
      if (kind === 'remove') {
        setStatus('Removing...')
        if (await removeMember(tenant!, member.name, idempotencyKey.current, (n) => setStatus(`Removing... retrying (${n} of ${removeRetry.attempts})`)) === 'pending') {
          setPending(true); setStatus(''); setBusy(false)
          return
        }
        done = `${who} was removed from the team.`
      } else {
        const enabled = kind === 'role' ? member.enabled : kind === 'enable'
        await updateUser(member.name, { roles: kind === 'role' ? [role] : member.roles, enabled })
        done = kind === 'role' ? `${who} now has the ${role} role.` : `${who} is ${enabled ? 'enabled' : 'disabled'}.`
      }
      setKind(null)
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
      onNotice(done, kind === 'remove')
    } catch (err) {
      if (err instanceof TeamApiError && err.status === 502 && err.flags.new_idempotency_key) idempotencyKey.current = crypto.randomUUID() // a failed Engine operation replays for its key
      if (!(err instanceof TeamApiError) || err.status === 409) void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
      setError(err); setStatus('')
    }
    setBusy(false)
  }

  const retryable = error instanceof TeamApiError && (error.flags.retryable === true || error.status === 0 || error.status === 503)
  const copy = kind && kind !== 'role' ? COPY[kind] : null
  return (
    <>
      <Menu.Root>
        <Menu.Trigger ref={trigger} render={<Button variant="ghost" className="size-8 rounded-lg p-0 touch:size-11" aria-label={`Actions for ${who}`} />}><MoreHorizontal className="h-4 w-4" aria-hidden="true" /></Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner align="end" sideOffset={4} className="z-50">
            <Menu.Popup className="min-w-48 rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10">
              <Menu.Item className={ITEM} onClick={() => open('role')}>Change role</Menu.Item>
              <Menu.Item className={ITEM} onClick={() => open(member.enabled ? 'disable' : 'enable')}>{member.enabled ? 'Disable access' : 'Enable access'}</Menu.Item>
              {tenant && !isOwnerRow(member.roles) && <Menu.Item className={`${ITEM} text-destructive`} onClick={() => open('remove')}>Remove from team</Menu.Item>}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Dialog open={kind !== null} onOpenChange={(next) => { if (!next && !busy) setKind(null) }}>
        <DialogContent finalFocus={trigger} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{copy ? copy.title : 'Change role'}</DialogTitle>
            <DialogDescription>{copy ? copy.body(who) : `${who} keeps one role. Their access changes immediately.`}</DialogDescription>
          </DialogHeader>
          {kind === 'role' && (
            <div className="grid gap-1.5">
              <Label htmlFor="member-role">Role</Label>
              <SelectField id="member-role" className={SELECT_CLASS} value={role} onChange={(e) => setRole(e.target.value)} disabled={busy}>
                <option value="" disabled>Choose a role</option>
                {options.map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}
              </SelectField>
            </div>
          )}
          <p role="status" className="text-sm text-muted-foreground empty:hidden">{status || (pending ? 'This person is still being removed. Retry to check again.' : '')}</p>
          {error !== null && <ErrorNotice error={error} remaining={null} message={memberErrorMessage(error)} />}
          <DialogFooter className="gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="h-12" disabled={busy} onClick={() => setKind(null)}>Cancel</Button>
            <Button type="button" className="h-12" variant={kind === 'role' || kind === 'enable' ? 'default' : 'destructive'} disabled={busy || (kind === 'role' && (!role || role === member.roles[0]))} onClick={confirm}>
              {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />}
              {kind === 'role' ? 'Save role' : pending ? 'Retry removal' : retryable ? 'Try again' : copy?.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
