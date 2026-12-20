import { useEffect, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/alert'
import { Input } from '@/components/ui/input'
import { Button, Field, FieldGroup, Label } from '@/components/ui/primitives'
import { useAuthStore } from '@/lib/auth-store'
import { friendlyAuthError, hasLocalProvider, type ExternalSignInLink } from '@/lib/sign-in-providers'
import type { AuthProvider } from '@/types/api'

type AuthMode = 'password' | 'magic'

const defaultProviders: AuthProvider[] = [
  { name: 'password', label: 'Email & Password' },
  { name: 'magic_link', label: 'Magic Link' },
]

interface LoginFormProps {
  onSuccess?: () => void
  className?: string
}

/** Workspace sign-in: email and password, or a one-time link when the workspace enables it. The page supplies the heading. */
export function LoginForm({ onSuccess, className }: LoginFormProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // Existing teams usually have passwords; keep password sign-in as the
  // primary path and leave passwordless sign-in available as an option.
  const [preferredMode, setMode] = useState<AuthMode>('password')
  const [magicSentTo, setMagicSentTo] = useState('')
  const { login, fetchProviders, requestMagicLink, requestEmailVerification, providers, magicLinkEnabled, isLoading, error, errorType, clearError } = useAuthStore()

  const availableProviders = providers.length > 0 ? providers : defaultProviders
  const hasPassword = hasLocalProvider(availableProviders, 'password')
  const hasMagic = hasLocalProvider(availableProviders, 'magic_link')
  const mode: AuthMode = hasPassword && !hasMagic ? 'password' : hasMagic && !hasPassword ? 'magic' : preferredMode

  useEffect(() => {
    void fetchProviders()
  }, [fetchProviders])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      if (mode === 'password' && hasPassword) {
        await login(email, password)
        onSuccess?.()
        return
      }
      if (!hasMagic) return
      await requestMagicLink(email)
      setMagicSentTo(email.trim())
    } catch {
      // The auth store carries the error.
    }
  }

  const switchMode = (nextMode: AuthMode) => {
    if (nextMode === 'password' && !hasPassword) return
    if (nextMode === 'magic' && !hasMagic) return
    setMode(nextMode)
    setMagicSentTo('')
    if (error) clearError()
  }

  // Owners who signed up on Assistant keep their password in Assistant, so a rejected workspace password points them there.
  const friendly = friendlyAuthError(error)
  const errorMessage = mode === 'password' && friendly === 'Invalid email or password'
    ? 'Invalid email or password. If you signed up on Assistant, sign in with your Assistant account below.'
    : friendly

  return (
    <div className={className ?? 'flex w-full flex-col gap-4 text-left'}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {magicSentTo && mode === 'magic' && !error ? (
          <MagicLinkSentNotice email={magicSentTo} onReset={() => { setMagicSentTo(''); clearError() }} />
        ) : null}

        <FieldGroup>
          <Field>
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => { setEmail(e.target.value); if (error) clearError() }}
              required
              autoFocus
              autoComplete="email"
              aria-invalid={errorMessage ? true : undefined}
              aria-describedby={errorMessage ? 'login-error' : undefined}
            />
          </Field>

          {mode === 'password' && hasPassword ? (
            <Field>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => { setPassword(e.target.value); if (error) clearError() }}
                required
                autoComplete="current-password"
                aria-invalid={errorMessage ? true : undefined}
                aria-describedby={errorMessage ? 'login-error' : undefined}
              />
            </Field>
          ) : !magicSentTo ? (
            <p className="text-sm text-ws-ink-2">
              We’ll email you a one-time sign-in link. Open it on this device to finish signing in.
            </p>
          ) : null}

          {errorMessage && (
            <LoginError
              message={errorMessage}
              onResendVerification={errorType === 'email_verification_required' ? async () => {
                try {
                  await requestEmailVerification(email)
                  setMagicSentTo(email.trim())
                  clearError()
                } catch { /* The auth store carries the error. */ }
              } : undefined}
            />
          )}

          <Button type="submit" block busy={isLoading} className="sm:h-9 sm:min-h-9">
            {mode === 'password' && hasPassword ? 'Sign in' : magicSentTo ? 'Send another link' : 'Email me a sign-in link'}
          </Button>
        </FieldGroup>
      </form>

      {hasPassword && magicLinkEnabled && (
        <button
          type="button"
          onClick={() => switchMode(mode === 'password' ? 'magic' : 'password')}
          className="mx-auto min-h-11 rounded-md px-2 text-sm font-medium text-ws-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ws-accent sm:min-h-8"
        >
          {mode === 'password' ? 'Email me a sign-in link' : 'Sign in with a password instead'}
        </button>
      )}
    </div>
  )
}

export function MagicLinkSentNotice({ email, onReset }: { email: string; onReset: () => void }) {
  return (
    <Alert
      tone="success"
      existing
      summary="Check your inbox"
      next={<>We sent a sign-in link to <span className="font-semibold">{email}</span>. Open it on this device to finish signing in.</>}
      action={<Button type="button" variant="secondary" size="sm" onClick={onReset}>Use another email</Button>}
    />
  )
}

export function LoginError({ message, onResendVerification }: { message: string; onResendVerification?: () => void }) {
  return (
    <Alert id="login-error" summary={message} action={onResendVerification && (
      <Button type="button" variant="secondary" size="sm" onClick={onResendVerification}>
        Resend verification email
      </Button>
    )} />
  )
}

/** Secondary sign-in links (Undakit Cloud, federated providers). Rendered under the page's "or" divider. */
export function SignInProviderLinks({ links }: { links: ExternalSignInLink[] }) {
  if (links.length === 0) return null
  return (
    <nav aria-label="Other ways to sign in">
      <ul className="flex flex-col items-center gap-2">
        {links.map((link) => (
          <li key={link.id}>
            <a
              href={link.href}
              className="inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-ws-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ws-accent sm:min-h-8"
            >
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
