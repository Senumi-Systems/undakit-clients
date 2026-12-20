import { useState, type SyntheticEvent } from 'react'
import { Alert } from '@/components/ui/alert'
import { Input } from '@/components/ui/input'
import { Button, Field, FieldGroup, Label } from '@/components/ui/primitives'
import { openTenantWorkspace, redeemTenantHandoff, signInWithAssistant } from '@/lib/api/cloud-signin'
import { friendlyAuthError } from '@/lib/sign-in-providers'

interface CloudSignInFormProps {
  title?: string
  description?: string
  returnTo: string
  /** page: the form is the whole screen (h1). section: it opens inside a workspace sign-in (h2). */
  heading?: 'page' | 'section'
}

/**
 * Assistant account sign-in (Undakit Cloud). Opens the account's default workspace.
 * Limitation: Cloud picks the workspace, so a person with several workspaces
 * always lands in the default one; a workspace picker is a later ticket.
 */
export function CloudSignInForm({ title = 'Sign in to Assistant', description, returnTo, heading = 'page' }: CloudSignInFormProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      const session = await signInWithAssistant(email.trim(), password)
      await redeemTenantHandoff(session.tenant, session.handoffCode)
      // Stays pending: the browser is leaving this page.
      openTenantWorkspace(session.tenant, returnTo)
    } catch (err) {
      setError(friendlyAuthError(err instanceof Error ? err.message : ''))
      setPassword('')
      setPending(false)
    }
  }

  const Title = heading === 'page' ? 'h1' : 'h2'
  return (
    <form onSubmit={submit} aria-labelledby="cloud-sign-in-title" className="flex w-full flex-col gap-4 text-left">
      <div className="flex flex-col items-center gap-3 text-center">
        <Title id="cloud-sign-in-title" className={heading === 'page' ? 'text-[20px] font-bold leading-7 text-ws-ink' : 'text-base font-semibold text-ws-ink'}>{title}</Title>
        {description ? <p className="text-sm text-ws-ink-2">{description}</p> : null}
      </div>
      <FieldGroup>
        <Field>
          <Label htmlFor="assistant-email">Email</Label>
          <Input id="assistant-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="you@company.com" />
        </Field>
        <Field>
          <Label htmlFor="assistant-password">Password</Label>
          <Input id="assistant-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        </Field>
        {error ? <Alert id="cloud-sign-in-error" summary={error} /> : null}
        <Button type="submit" block busy={pending} className="sm:h-9 sm:min-h-9">Sign in</Button>
      </FieldGroup>
    </form>
  )
}
