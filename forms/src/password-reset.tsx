import {useState} from 'react'
import {ArrowRight, LoaderCircle, LockKeyhole} from 'lucide-react'

export default function HojaPasswordReset() {
  const token = new URLSearchParams(location.hash.slice(1)).get('token')?.replace(/[^a-f0-9]/gi, '').slice(0, 64) || ''
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)
  const [done, setDone] = useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage(''); setError(false)
    try {
      const response = await fetch(token ? '/api/cloud/auth/password/reset' : '/api/cloud/auth/password/reset/request', {method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify(token ? {token,password} : {email:email.trim(),product_id:'hoja'})})
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'Password reset could not be completed.')
      if (token) setDone(true)
      setMessage(token ? 'Your password has been changed. You can now sign in to the operator console.' : 'If a verified account exists, a password reset link will arrive by email.')
    } catch (cause) { setError(true); setMessage(cause instanceof Error ? cause.message : 'Password reset could not be completed.') }
    finally { setBusy(false) }
  }
  return <main className="signup-page"><header className="signup-brand"><span className="hoja-logo">h</span><span>Hoja <small>by Undakit</small></span></header><section className="signup-result hoja-login-card"><span className="hoja-logo">h</span><h1>{done ? 'Password changed.' : token ? 'Choose a new password.' : 'Reset your password.'}</h1><p>{token ? 'Choose a new password for your Cloud account.' : 'Enter your Cloud account email and we’ll send a reset link if the address is verified.'}</p><form className="login-fields" onSubmit={submit}>{token ? !done && <label>New password<input type="password" autoComplete="new-password" minLength={10} maxLength={128} required value={password} onChange={(event)=>setPassword(event.target.value)} placeholder="At least 10 characters"/></label> : <label>Email<input type="email" autoComplete="email" required value={email} onChange={(event)=>setEmail(event.target.value)} placeholder="you@organization.com"/></label>}{message && <p className={error ? 'signup-error' : 'secure-note'} role="status">{message}</p>}{!done && <button className="signup-submit" disabled={busy}>{busy ? <><LoaderCircle size={16} className="spin"/> Please wait…</> : <><LockKeyhole size={16}/> {token ? 'Set new password' : 'Email me a reset link'} <ArrowRight size={16}/></>}</button>}<a className="reset-login-link" href="/login">Back to sign in <ArrowRight size={15}/></a></form></section></main>
}
