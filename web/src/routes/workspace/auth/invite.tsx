import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { sitePath } from '@/lib/basepath'
import {
  acceptInvitation, forgetInviteToken, goToWorkspace, InvitationError, lookupInvitation, redeemHandoff, readInviteToken, scrubInviteToken, signOutOfCloud,
} from '@/lib/api/invitations'

type Next = 'retry' | 'signout' | 'sign-in' | 'none'
interface Problem { title: string; body: string; next: Next; wait?: number; fixName?: boolean }

const ASK_OWNER = 'Ask the person who invited you to send a new invitation.'

/** Plain-language copy and next step for every status Cloud documents for lookup and accept. */
function describe(error: unknown): Problem {
  if (!(error instanceof InvitationError)) return { title: 'Something went wrong', body: 'Try again in a moment.', next: 'retry' }
  const { status, code, retryAfter } = error
  if (code === 'sign_in.failed') return { title: 'You have joined, but we could not sign you in', body: 'Your invitation worked. Sign in with your email to open the workspace.', next: 'sign-in' }
  if (status === 404 || code === 'invitation.invalid') return { title: 'This link no longer works', body: `It may have expired, been replaced by a newer invitation, or already been used. ${ASK_OWNER}`, next: 'none' }
  if (code === 'invitation.wrong_account') return { title: 'You are signed in to a different account', body: 'This invitation was sent to another email address. Sign out of the other account, then join with this invitation.', next: 'signout' }
  if (code === 'invitation.account_unverified') return { title: 'This email needs to be confirmed first', body: 'An account with this email exists but was never confirmed, so we cannot add it to a workspace. Ask the workspace owner for help.', next: 'none' }
  if (code === 'invitation.failed') return { title: 'We could not add you to the workspace', body: `Nothing was changed on your account. ${ASK_OWNER}`, next: 'none' }
  if (status === 400) return { title: 'Check your name', body: 'Enter your full name, up to 140 characters.', next: 'none', fixName: true }
  if (status === 429) return { title: 'Too many attempts', body: 'Please wait a little before trying again.', next: 'retry', wait: retryAfter ?? 60 }
  if (status === 503 && error.accepted) return { title: 'You have joined, but we could not sign you in', body: 'Your invitation worked. Sign in with your email to open the workspace.', next: 'sign-in' }
  if (code === 'invitation.accepting') return { title: 'This is taking longer than usual', body: 'We are still setting up your access. Nothing is lost. Try again to continue.', next: 'retry' }
  if (status === 0) return { title: 'We could not reach Undakit Cloud', body: 'Check your connection, then try again.', next: 'retry' }
  return { title: 'We could not finish just now', body: 'This is usually temporary. Try again in a moment.', next: 'retry' }
}

function WaitButton({ seconds, onClick, children }: { seconds?: number; onClick: () => void; children: ReactNode }) {
  const [until] = useState(() => Date.now() + (seconds ?? 0) * 1000)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!seconds) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [seconds])
  const left = Math.max(0, Math.ceil((until - now) / 1000))
  return <Button type="button" className="h-12 w-full" disabled={left > 0} onClick={onClick}>{left > 0 ? `Try again in ${left} s` : children}</Button>
}

function ProblemPanel({ problem, onRetry, onSignOut, busy }: { problem: Problem; onRetry: () => void; onSignOut: () => void; busy: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.focus() }, [problem])
  return (
    <div ref={ref} tabIndex={-1} role="alert" className="space-y-4 outline-none">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{problem.title}</h2>
        <p className="text-sm text-muted-foreground">{problem.body}</p>
      </div>
      {problem.next === 'retry' && <WaitButton seconds={problem.wait} onClick={onRetry}>Try again</WaitButton>}
      {problem.next === 'signout' && <Button type="button" className="h-12 w-full" disabled={busy} onClick={onSignOut}>Sign out of the other account</Button>}
      {problem.next === 'sign-in' && <a href={sitePath('/workspace/auth/login')} className="inline-flex h-12 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">Go to sign in</a>}
    </div>
  )
}

export default function InviteAcceptPage() {
  const [token] = useState(readInviteToken)
  const [fullName, setFullName] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)
  const lookup = useQuery({ queryKey: ['invitation-lookup'], queryFn: () => lookupInvitation(token), enabled: !!token, retry: false, staleTime: Infinity, gcTime: 0 })
  const join = useMutation({
    mutationFn: async () => {
      const accepted = await acceptInvitation(token, fullName.trim())
      forgetInviteToken()
      const tenant = accepted.tenant_id || accepted.hostname
      try { await redeemHandoff(tenant, accepted.handoff_code) } catch { throw new InvitationError(401, 'sign_in.failed') }
      return tenant
    },
    onSuccess: (tenant) => goToWorkspace(tenant),
  })
  const signOut = useMutation({ mutationFn: signOutOfCloud, onSuccess: () => join.reset() })
  const invite = lookup.data

  useEffect(scrubInviteToken, [])

  useEffect(() => { if (invite) nameRef.current?.focus() }, [invite])

  const submit = (event: FormEvent) => { event.preventDefault(); if (fullName.trim()) join.mutate() }
  const lookupProblem: Problem | null = !token ? describe(new InvitationError(404, 'invitation.invalid')) : lookup.error ? describe(lookup.error) : null
  const joinProblem = join.error ? describe(join.error) : signOut.error ? describe(signOut.error) : null
  const hideForm = joinProblem && (joinProblem.next === 'none' || joinProblem.next === 'sign-in') && !joinProblem.fixName
  const retry = signOut.error ? () => signOut.mutate() : () => join.mutate()

  let content: ReactNode
  if (lookupProblem) content = <ProblemPanel key={lookup.errorUpdatedAt} problem={lookupProblem} busy={false} onRetry={() => void lookup.refetch()} onSignOut={() => undefined} />
  else if (!invite) content = <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Checking your invitation…</p>
  else if (join.isSuccess) content = <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />You have joined. Opening your workspace…</p>
  else if (hideForm) content = <ProblemPanel key={join.submittedAt} problem={joinProblem} busy={false} onRetry={retry} onSignOut={() => signOut.mutate()} />
  else content = (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="space-y-2">
        <Label htmlFor="invite-email">Email</Label>
        <Input id="invite-email" type="email" value={invite.email} readOnly className="h-12" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="invite-name">Full name</Label>
        <Input id="invite-name" ref={nameRef} value={fullName} onChange={(e) => setFullName(e.target.value)} required maxLength={140} autoComplete="name" className="h-12" aria-invalid={joinProblem?.fixName || undefined} />
      </div>
      {join.isPending && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Setting up your access. This can take a few seconds.</p>}
      {joinProblem && !join.isPending && <ProblemPanel key={join.submittedAt} problem={joinProblem} busy={signOut.isPending} onRetry={retry} onSignOut={() => signOut.mutate()} />}
      {(!joinProblem || joinProblem.fixName) && (
        <Button type="submit" className="h-12 w-full" disabled={join.isPending || !fullName.trim()}>{join.isPending ? 'Joining…' : 'Join'}</Button>
      )}
    </form>
  )

  return (
    <main className="flex min-h-svh items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <h1 className="text-xl font-semibold tracking-tight">{invite ? `Join ${invite.tenant_hostname}` : 'Accept your invitation'}</h1>
          {invite && <CardDescription>{invite.organization_name} invited you to {invite.tenant_hostname} as {invite.role}.</CardDescription>}
        </CardHeader>
        <CardContent>{content}</CardContent>
      </Card>
    </main>
  )
}
