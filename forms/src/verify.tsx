import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, LoaderCircle } from 'lucide-react'

type VerifyResponse = { tenant_id?: string; product_id?: string; handoff_code?: string; error?: string; retryable?: boolean }

export default function Verify({ token }: { token: string }) {
  const [state, setState] = useState<'working'|'error'|'invalid'>('working')
  const [message, setMessage] = useState('Verifying your account and opening your Hoja workspace.')
  const started = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    if (!token) { setState('invalid'); setMessage('This verification link is missing or has already been used. Sign in to continue.'); return }
    // Strict Mode replays effects in development. Verification tokens are single use,
    // so let only the first effect instance make the Cloud request.
    if (started.current) return
    started.current = true
    void (async () => {
      try {
        const response = await fetch('/api/cloud/auth/email/verify', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
        const result = await response.json().catch(() => ({})) as VerifyResponse
        if (!response.ok) throw new Error(result.error || 'Cloud could not verify this link. Sign in to request a fresh connection.')
        if (!result.tenant_id || !result.handoff_code || result.product_id !== 'hoja') throw new Error('Cloud verified your account but did not return a Hoja workspace handoff. Sign in after Hoja setup is complete.')
        const tenantPath = `/s/${encodeURIComponent(result.tenant_id)}`
        const csrfBootstrap = await fetch(`${tenantPath}/api/auth/me`, { credentials: 'include' })
        if (!csrfBootstrap.ok && csrfBootstrap.status !== 401) throw new Error('Could not prepare a secure workspace connection. Sign in again.')
        const csrf = document.cookie.match(/(?:^|;\s*)undakit_csrf=([^;]*)/)?.[1]
        if (!csrf) throw new Error('Could not prepare a secure workspace connection. Sign in again.')
        const exchange = await fetch(`${tenantPath}/api/auth/cloud/handoff`, { method:'POST', credentials:'include', headers:{'Content-Type':'application/json',...(csrf ? {'X-Undakit-CSRF-Token':decodeURIComponent(csrf)} : {})}, body:JSON.stringify({code:result.handoff_code,audience:'hoja'}) })
        if (!exchange.ok) throw new Error('Your secure Hoja connection could not be verified. Sign in to request a fresh connection.')
        if (mounted.current) location.replace(`${tenantPath}/forms`)
      } catch (cause) {
        if (!mounted.current) return
        setState('error'); setMessage(cause instanceof Error ? cause.message : 'Verification could not be completed.')
      }
    })()
    return () => { mounted.current = false }
  }, [token])
  return <main className="signup-page"><header className="signup-brand"><span className="hoja-logo">h</span><span>Hoja <small>by Undakit</small></span></header><section className="signup-result"><span className={`result-mark ${state === 'working' ? 'pending-mark' : ''}`}>{state === 'working' ? <LoaderCircle className="spin" size={21}/> : <Check size={21}/>}</span><p className="eyebrow">{state === 'working' ? 'SECURE WORKSPACE CONNECTION' : state === 'error' ? 'COULD NOT CONTINUE' : 'VERIFICATION LINK'}</p><h1>{state === 'working' ? 'Opening Hoja.' : state === 'error' ? 'Your account needs another step.' : 'Check your link.'}</h1><p>{message}</p>{state !== 'working' && <a className="signup-submit verify-login" href="/login">Sign in to Hoja <ArrowRight size={16}/></a>}</section></main>
}
