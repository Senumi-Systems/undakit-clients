import { useState } from 'react'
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

  const enter = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage('')
    try {
      const signed = await post<LoginResult>('/api/cloud/auth/signin', { email: email.trim(), password, product_id: 'hoja' })
      if (signed.response.status === 202 || signed.value.status === 'workspace_provisioning') { setPending(true); return }
      if (!signed.response.ok) throw new Error(signed.value.error || 'Those sign-in details did not work.')
      if (!signed.value.handoff_code || !signed.value.tenant_id || signed.value.product_id !== 'hoja') {
        if (signed.response.status === 403 || signed.value.error === 'product does not match the workspace') throw new Error('This Cloud workspace is not provisioned for Hoja yet. Contact your workspace owner or create a Hoja workspace from signup.')
        throw new Error(signed.value.error || 'Cloud could not prepare a secure Hoja sign-in.')
      }
      const tenantPath = `/s/${encodeURIComponent(signed.value.tenant_id)}`
      const csrf = document.cookie.match(/(?:^|;\s*)undakit_csrf=([^;]*)/)?.[1]
      const exchange = await fetch(`${tenantPath}/api/auth/cloud/handoff`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-Undakit-CSRF-Token': decodeURIComponent(csrf) } : {}) }, body: JSON.stringify({ code: signed.value.handoff_code, audience: 'hoja' }) })
      if (!exchange.ok) throw new Error('The secure workspace connection expired or could not be verified. Sign in again for a fresh connection.')
      location.assign(`${tenantPath}/forms`)
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Sign-in could not be completed.') }
    finally { setBusy(false) }
  }

  return <main className="signup-page"><header className="signup-brand"><span className="hoja-logo">h</span><span>Hoja <small>by Undakit</small></span><a href="/signup">Create a workspace</a></header><section className="signup-result hoja-login-card"><span className="hoja-logo">h</span><p className="eyebrow">WELCOME BACK</p><h1>Sign in to Hoja.</h1><p>Use the Cloud account connected to your Hoja workspace.</p>
    {pending ? <><p className="signup-error" role="status">Your workspace is still being prepared. Check again after setup is complete.</p><button className="signup-submit" onClick={() => setPending(false)}>Try again <ArrowRight size={16}/></button></> : <form className="login-fields" onSubmit={enter}><label>Email<input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@organization.com"/></label><label>Password<input type="password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)}/></label>{message && <p className="signup-error" role="alert">{message}</p>}<button className="signup-submit" disabled={busy}>{busy ? <><LoaderCircle size={16} className="spin"/> Connecting…</> : <>Continue to Hoja <ArrowRight size={16}/></>}</button></form>}
    <p className="secure-note"><LockKeyhole size={13}/> Cloud verifies your account; Engine creates a tenant-scoped session.</p></section></main>
}
