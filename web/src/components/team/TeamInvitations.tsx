import { Alert } from '@/components/ui/alert'
import { Avatar } from '@/components/ui/avatar'
import { useMemo, useState } from 'react'
import type { FormEvent, SyntheticEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCw, Send, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { fetchRoles } from '@/lib/api/system'
import { TeamApiError, assignableRoles, createInvitation, resendInvitation, revokeInvitation, teamErrorMessage } from '@/lib/api/team'
import type { Invitation } from '@/lib/api/team'
import { CLOUD_PASSWORD_ID, isCloudSessionError, useRetryCountdown, type TeamInvitationsState } from './team-invitations-state'
import { formatDisplayDateTime } from '@/lib/formatters'
import { SelectField } from '@/components/ui/select-field'
import { signInWithAssistant, AssistantSignInError } from '@/lib/api/cloud-signin'
import { useAuthStore } from '@/lib/auth-store'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const SELECT_CLASS = 'h-12 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50'
export function ErrorNotice({ error, remaining, message, onRetry }: { error: unknown; remaining: number | null; message?: string; onRetry?: () => void }) {
  const action = onRetry ? <Button variant="outline" size="sm" className="h-12" onClick={onRetry}>Retry</Button> : undefined
  return <Alert summary={message ?? teamErrorMessage(error, remaining ?? undefined)} action={action} />
}

function InviteDialog({ tenant, open, onOpenChange, onInvited, onCloudSignInNeeded }: {
  tenant: string; open: boolean; onOpenChange: (open: boolean) => void; onInvited: (email: string) => void; onCloudSignInNeeded: () => void
}) {
  const queryClient = useQueryClient()
  const { data: roles, isLoading: rolesLoading } = useQuery({ queryKey: ['admin', 'roles'], queryFn: fetchRoles })
  const options = useMemo(() => assignableRoles(roles), [roles])
  const [{ email, role }, setForm] = useState({ email: '', role: '' })
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; role?: string }>({})
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const countdown = useRetryCountdown()
  const blocked = countdown.remaining !== null && countdown.remaining > 0
  const selected = options.find((option) => option.name === role)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const next = { email: EMAIL_PATTERN.test(email.trim()) ? undefined : 'Enter a valid email address.', role: selected ? undefined : 'Choose one role.' }
    setFieldErrors(next)
    if (next.email || next.role) return
    setBusy(true)
    setError(null)
    try {
      await createInvitation(tenant, { email: email.trim(), role })
      onInvited(email.trim())
      setForm({ email: '', role: '' })
      onOpenChange(false)
    } catch (err) {
      if (isCloudSessionError(err)) {
        // The password panel above the list takes over; the dialog closes so the header action can focus it.
        onCloudSignInNeeded()
        onOpenChange(false)
      } else {
        countdown.arm(err)
        setError(err)
      }
      if (err instanceof TeamApiError && err.status === 502) void queryClient.invalidateQueries({ queryKey: ['team', 'invitations', tenant] }) // a mail failure still saved the invitation
    }
    setBusy(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader><DialogTitle>Invite a team member</DialogTitle><DialogDescription>They get an email link and join with exactly the role you pick.</DialogDescription></DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="invite-email">Email</Label>
            <Input id="invite-email" type="email" inputMode="email" autoComplete="off" className="h-12" value={email}
              onChange={(e) => setForm({ email: e.target.value, role })} aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? 'invite-email-error' : undefined} />
            {fieldErrors.email && <p id="invite-email-error" role="alert" className="text-xs text-destructive">{fieldErrors.email}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="invite-role">Role</Label>
            <SelectField id="invite-role" className={SELECT_CLASS} value={role} onChange={(e) => setForm({ email, role: e.target.value })} disabled={rolesLoading || options.length === 0}
              aria-invalid={Boolean(fieldErrors.role)} aria-describedby="invite-role-help">
              <option value="">{rolesLoading ? 'Loading roles...' : options.length === 0 ? 'No roles available' : 'Choose a role'}</option>
              {options.map((option) => <option key={option.name} value={option.name}>{option.name}</option>)}
            </SelectField>
            {fieldErrors.role && <p role="alert" className="text-xs text-destructive">{fieldErrors.role}</p>}
            <p id="invite-role-help" className="min-h-4 text-xs text-muted-foreground">{selected && (selected.description?.trim() || (selected.workspace_access ? 'Can open this workspace.' : 'Workspace sign-in is not included for this role.'))}</p>
          </div>
          {error !== null && <ErrorNotice error={error} remaining={countdown.remaining} />}
          <DialogFooter className="gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="h-12" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" className="h-12" disabled={busy || blocked}><Send className="mr-1 h-4 w-4" aria-hidden="true" />{busy ? 'Sending...' : 'Send invitation'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** "Invited 2 days ago" from the Cloud timestamp; falls back to the date when the value does not parse. */
function invitedAgo(sentAt: string, now = Date.now()): string {
  const then = Date.parse(sentAt)
  if (Number.isNaN(then)) return `Invited ${formatDisplayDateTime(sentAt, 'created')}`
  const minutes = Math.round((then - now) / 60000)
  const units: [Intl.RelativeTimeFormatUnit, number][] = [['day', 1440], ['hour', 60], ['minute', 1]]
  const [unit, size] = units.find(([, size]) => Math.abs(minutes) >= size) ?? ['minute', 1]
  return `Invited ${new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(Math.round(minutes / size), unit)}`
}

function InvitationRow({ invitation: i, busy, onResend, onRevoke }: { invitation: Invitation; busy: boolean; onResend: () => void; onRevoke: () => void }) {
  const canResend = i.status === 'pending' || i.status === 'expired'
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-ws-line px-4 py-3 first:border-t-0">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar name={i.email} size={32} />
        <div className="min-w-0">
          <p className="break-all text-[14px] font-semibold text-ws-ink">{i.email}</p>
          <p className="text-[13px] text-ws-ink-3">
            {invitedAgo(i.last_sent_at ?? i.created_at)} · {i.status === 'failed' ? (i.failure_reason || 'The invitation could not be completed').replace(/\.$/, '') + '. Invite them again to retry.' : i.status}
          </p>
        </div>
      </div>
      <div className="flex w-full items-center justify-end gap-2 pl-11 @min-[640px]/settings:w-auto @min-[640px]/settings:pl-0">
        <Badge variant="outline">{i.role}</Badge>
        {canResend && <Button variant="ghost" size="sm" className="h-12" disabled={busy} onClick={onResend} aria-label={`Resend invitation to ${i.email}`}><RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />Resend</Button>}
        {i.status === 'pending' && <Button variant="ghost" size="sm" className="h-12" disabled={busy} onClick={onRevoke} aria-label={`Cancel invitation to ${i.email}`}><Undo2 className="mr-1.5 h-4 w-4" aria-hidden="true" />Cancel</Button>}
      </div>
    </li>
  )
}


/** Calm panel shown when Cloud needs the Assistant password again. Confirming it sets the Cloud session cookie; the workspace session is not touched. */
function CloudSignInPanel({ team }: Readonly<{ team: TeamInvitationsState }>) {
  const email = useAuthStore((state) => state.user?.email ?? '')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      await signInWithAssistant(email, password)
      team.cloudSignedIn()
    } catch (err) {
      const unreachable = err instanceof AssistantSignInError && err.status === 0
      setError(unreachable ? "Couldn't reach Assistant. Try again." : err instanceof Error && err.message ? err.message : 'Try again.')
      setPassword('')
      setPending(false)
    }
  }
  return (
    <section aria-labelledby="team-cloud-sign-in-title" className="rounded-ws-card border border-ws-line bg-ws-paper p-4">
      <h2 id="team-cloud-sign-in-title" className="text-[15px] font-semibold text-ws-ink">Confirm your Assistant password to invite people</h2>
      <p className="mt-1 text-[13px] text-ws-ink-3">Inviting is done through your Assistant account.</p>
      <form onSubmit={submit} noValidate className="mt-3 grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="team-cloud-email">Email</Label>
          <Input id="team-cloud-email" type="email" className="h-12" value={email} readOnly />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="team-cloud-password">Password</Label>
          <Input id={CLOUD_PASSWORD_ID}  type="password" className="h-12" autoComplete="current-password" required
            value={password} onChange={(event) => setPassword(event.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? 'team-cloud-error' : undefined} />
        </div>
        {error && <p id="team-cloud-error" role="alert" className="text-sm text-ws-red-ink">{error}</p>}
        <div>
          <Button type="submit" className="h-12" disabled={pending || !password}>{pending ? 'Checking...' : 'Continue'}</Button>
        </div>
      </form>
    </section>
  )
}

/** Notices above the people list: the status line, the missing-workspace problem, the Cloud password panel, and one list error with Retry. */
export function TeamInvitationAlerts({ team }: Readonly<{ team: TeamInvitationsState }>) {
  return (
    <div className="space-y-3">
      {team.notice && <p role="status" className="rounded-md bg-ws-surface-2 px-3 py-2 text-sm text-ws-ink">{team.notice}</p>}
      {!team.tenant && !team.tenantLoading && (
        <Alert summary={`Studio could not identify this workspace in Undakit Cloud${team.tenantError ? ', so invitations are unavailable' : ''}.`} next="Reload the page or try again."
          action={<Button variant="outline" size="sm" className="h-12" onClick={team.retryTenant}>Try again</Button>} />
      )}
      {team.tenant && team.cloudSignInNeeded && <CloudSignInPanel team={team} />}
      {team.listError != null && <ErrorNotice error={team.listError} remaining={team.remaining} onRetry={team.error ? () => { void team.refetch() } : undefined} />}
    </div>
  )
}

/** Pending invitations as rows of the people list, after the people. */
export function TeamInvitationRows({ team }: Readonly<{ team: TeamInvitationsState }>) {
  if (team.tenantLoading || (team.tenant && team.isLoading)) {
    return <li role="status" className="border-t border-ws-line px-4 py-6 text-center text-sm text-ws-ink-3">Loading invitations...</li>
  }
  return (
    <>
      {team.invitations?.map((invitation) => (
        <InvitationRow key={invitation.id} invitation={invitation} busy={team.busyId === invitation.id}
          onResend={() => team.run(invitation.id, () => resendInvitation(team.tenant!, invitation.id), `Invitation re-sent to ${invitation.email}.`)}
          onRevoke={() => team.run(invitation.id, () => revokeInvitation(team.tenant!, invitation.id), `Invitation to ${invitation.email} revoked.`)} />
      ))}
    </>
  )
}

/** The invite dialog, opened by the page header's Invite someone action. */
export function TeamInviteDialog({ team }: Readonly<{ team: TeamInvitationsState }>) {
  if (!team.tenant) return null
  return <InviteDialog tenant={team.tenant} open={team.inviteOpen} onOpenChange={team.setInviteOpen} onInvited={team.invited} onCloudSignInNeeded={team.requestCloudSignIn} />
}
