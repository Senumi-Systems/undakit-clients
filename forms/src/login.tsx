import { useEffect, useState } from 'react'
import { ArrowRight, LoaderCircle, LockKeyhole } from 'lucide-react'

type LoginResult = { tenant_id?: string; handoff_code?: string; product_id?: string; status?: string; error?: string }
async function post<T extends LoginResult>(path: string, body: unknown): Promise<{ response: Response; value: T }> {
  const response = await fetch(path, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const value = await response.json().catch(() => ({})) as T
  return { response, value }
}

export default function HojaLogin() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(false)
  const [linkBusy, setLinkBusy] = useState(false)
  const [linkSent, setLinkSent] = useState(false)

  const enterWorkspace = async (signed: { response: Response; value: LoginResult }) => {
    if (signed.response.status === 202 || signed.value.status === 'workspace_provisioning') { setPending(true); return }
    if (!signed.response.ok) throw new Error(signed.value.error || 'Those sign-in details did not work.')
    if (!signed.value.handoff_code || !signed.value.tenant_id || signed.value.product_id !== 'hoja') {
      if (signed.response.status === 403 || signed.value.error === 'product does not match the workspace') throw new Error('This Cloud workspace is not provisioned for Hoja yet. Contact your workspace owner or create a Hoja workspace from signup.')
      throw new Error(signed.value.error || 'Cloud could not prepare a secure Hoja sign-in.')
    }
    const tenantPath = `/s/${encodeURIComponent(signed.value.tenant_id)}`
    const csrfBootstrap = await fetch(`${tenantPath}/api/auth/me`, { credentials: 'include' })
    if (!csrfBootstrap.ok && csrfBootstrap.status !== 401) {
      throw new Error('Could not prepare a secure workspace connection. Sign in again.')
    }
    const csrf = document.cookie.match(/(?:^|;\s*)undakit_csrf=([^;]*)/)?.[1]
    if (!csrf) throw new Error('Could not prepare a secure workspace connection. Sign in again.')
    const exchange = await fetch(`${tenantPath}/api/auth/cloud/handoff`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-Undakit-CSRF-Token': decodeURIComponent(csrf) } : {}) }, body: JSON.stringify({ code: signed.value.handoff_code, audience: 'hoja' }) })
    if (!exchange.ok) throw new Error('The secure workspace connection expired or could not be verified. Sign in again for a fresh connection.')
    // Return only to a page of the workspace that was just signed in to.
    const returnTo = new URLSearchParams(location.search).get('returnTo') || ''
    location.assign(returnTo === `${tenantPath}/forms` || returnTo.startsWith(`${tenantPath}/forms?`) ? returnTo : `${tenantPath}/forms`)
  }

  useEffect(() => {
    const token = new URLSearchParams(location.hash.slice(1)).get('magic_token')
    if (!token) return
    history.replaceState(null, '', location.pathname + location.search)
    setBusy(true); setMessage('Checking your sign-in link…')
    void post<LoginResult>('/api/cloud/auth/magic-link/verify', { token, product_id: 'hoja' })
      .then(enterWorkspace)
      .catch((cause) => setMessage(cause instanceof Error ? cause.message : 'This sign-in link could not be used. Request a new one.'))
      .finally(() => setBusy(false))
  }, [])

  const enter = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage('')
    try {
      await enterWorkspace(await post<LoginResult>('/api/cloud/auth/signin', { email: email.trim(), password, product_id: 'hoja' }))
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Sign-in could not be completed.') }
    finally { setBusy(false) }
  }

  const requestSignInLink = async () => {
    setLinkBusy(true); setMessage(''); setLinkSent(false)
    try {
      const result = await post<{ error?: string }>('/api/cloud/auth/magic-link/request', { email: email.trim(), product_id: 'hoja' })
      if (!result.response.ok) throw new Error(result.value.error || 'Could not send a sign-in link. Try again.')
      setLinkSent(true)
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not send a sign-in link. Try again.') }
    finally { setLinkBusy(false) }
  }

  return <main className="signup-page"><header className="signup-brand"><span className="hoja-logo">h</span><span>Hoja <small>by Undakit</small></span><a href="/signup">Create a workspace</a></header><section className="signup-result hoja-login-card"><span className="hoja-logo">h</span><p className="eyebrow">WELCOME BACK</p><h1>Sign in to Hoja.</h1><p>Use the Cloud account connected to your Hoja workspace.</p>
    {pending ? <><p className="signup-error" role="status">Your workspace is still being prepared. Check again after setup is complete.</p><button className="signup-submit" onClick={() => setPending(false)}>Try again <ArrowRight size={16}/></button></> : <form className="login-fields" onSubmit={enter}><label>Email<input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@organization.com"/></label><label>Password<input type="password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)}/></label>{message && <p className="signup-error" role="alert">{message}</p>}{linkSent && <p role="status">If an eligible account exists, a sign-in link will arrive by email.</p>}<button className="signup-submit" disabled={busy}>{busy ? <><LoaderCircle size={16} className="spin"/> Connecting…</> : <>Continue to Hoja <ArrowRight size={16}/></>}</button><button type="button" className="login-link-button" disabled={linkBusy || !email.trim()} onClick={requestSignInLink}>{linkBusy ? 'Sending link…' : 'Can’t sign in? Email me a sign-in link'}</button></form>}
    <a className="reset-login-link" href="/reset-password">Forgot your password? <ArrowRight size={15}/></a><p className="secure-note"><LockKeyhole size={13}/> Cloud verifies your account; Engine creates a tenant-scoped session.</p></section></main>
}
