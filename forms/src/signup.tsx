import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, LoaderCircle, LockKeyhole } from 'lucide-react'

type Status = 'form' | 'pending' | 'verification' | 'error'
type UseCase = 'feedback' | 'research' | 'onboarding' | 'event' | 'storefront' | 'both' | 'other'
type Starter = 'feedback' | 'onboarding' | 'blank'
type SignupResult = { status?: string; stage?: string; retryable?: boolean }
type SignupPayload = {
  product_id: 'hoja'
  full_name: string
  email: string
  password: string
  organization_name: string
  business: { use_case: UseCase; starter_choice: Starter; team_size: string }
}

const USE_CASES: Array<{ id: UseCase; label: string; detail: string }> = [
  { id: 'feedback', label: 'Forms', detail: 'Ask questions and collect answers.' },
  { id: 'storefront', label: 'Storefront', detail: 'Show products and take orders.' },
  { id: 'both', label: 'Both', detail: 'Use forms and take orders in one place.' },
]

function requestedUseCase(): UseCase {
  if (typeof window === 'undefined') return 'feedback'
  const value = new URLSearchParams(window.location.search).get('use_case')
  return USE_CASES.some((item) => item.id === value) ? value as UseCase : 'feedback'
}

function cloudError(body: unknown): string {
  if (typeof body !== 'object' || body === null) return 'We couldn’t create your account. Please try again.'
  const error = 'error' in body && typeof body.error === 'string' ? body.error : ''
  const message = 'message' in body && typeof body.message === 'string' ? body.message : ''
  return message || error || 'We couldn’t create your account. Please try again.'
}

function signupKey(): string {
  return globalThis.crypto?.randomUUID?.() || `hoja-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export default function Signup() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [workspace, setWorkspace] = useState('')
  const [useCase, setUseCase] = useState<UseCase>(requestedUseCase)
  const [starter, setStarter] = useState<Starter>('feedback')
  const [teamSize, setTeamSize] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [status, setStatus] = useState<Status>('form')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const idem = useRef(signupKey())
  const signupPayload = useRef<SignupPayload | null>(null)
  const requestBusy = useRef(false)
  const nextPollMs = useRef(5_000)
  const checkSignup = useCallback(async (automatic = false) => {
    if (!signupPayload.current || requestBusy.current) return
    requestBusy.current = true
    setBusy(true)
    if (!automatic) setError('')
    try {
      const response = await fetch('/api/cloud/signup', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idem.current },
        body: JSON.stringify(signupPayload.current),
      })
      const body = await response.json().catch(() => ({})) as SignupResult
      if (response.status === 202 || body.status === 'provisioning' || body.status === 'verification_pending') {
        setStatus('pending')
        setError(body.status === 'verification_pending' ? 'Workspace setup is complete. Cloud is retrying the verification email; Hoja will check again automatically.' : '')
      } else if (response.status === 201 && body.status === 'verification_required') {
        setStatus('verification')
      } else if (response.ok && (body.status === 'ready' || body.status === 'active')) {
        // This response is not expected from the current Cloud contract. Keep this branch
        // explicit so the UI never treats an arbitrary 2xx response as a completed setup.
        setStatus('verification')
      } else {
        const detail = cloudError(body)
        const code = typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string' ? body.error : ''
        if (response.status === 409 && /email|account|user/i.test(detail)) setError('An account with this email may already exist. Sign in or use another email address.')
        else if (response.status === 409) setError(`Cloud could not resume this signup: ${detail} Keep the original details or sign in before starting another setup.`)
        else if (code === 'use_case_required') setError('Choose what you want to use Hoja for before continuing.')
        else setError(detail)
        if (automatic && response.status >= 500) {
          setError('Cloud could not check setup just now. Hoja will retry automatically.')
          setStatus('pending')
        } else setStatus('error')
      }
    } catch {
      setError(automatic ? 'Could not reach Cloud just now. Hoja will retry automatically.' : 'We couldn’t reach Cloud. Your details are still on this page; try again to resume the same signup safely.')
      setStatus(automatic ? 'pending' : 'error')
    } finally {
      requestBusy.current = false
      setBusy(false)
    }
  }, [])
  useEffect(() => {
    if (status !== 'pending' || busy) return
    const timer = window.setTimeout(() => {
      nextPollMs.current = Math.min(60_000, nextPollMs.current * 2)
      void checkSignup(true)
    }, nextPollMs.current)
    return () => window.clearTimeout(timer)
  }, [busy, checkSignup, status])
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    signupPayload.current = { product_id: 'hoja', full_name: fullName.trim(), email: email.trim(), password, organization_name: workspace.trim(), business: { use_case: useCase, starter_choice: useCase === 'storefront' ? 'blank' : starter, team_size: teamSize } }
    nextPollMs.current = 5_000
    void checkSignup()
  }

  if (status === 'verification') return <main className="signup-page"><header className="signup-brand"><span className="hoja-logo">h</span><span>Hoja <small>by Undakit</small></span></header><section className="signup-result"><span className="result-mark"><Check size={21}/></span><p className="eyebrow">CHECK YOUR INBOX</p><h1>One quick step.</h1><p>Cloud accepted your signup and requested email verification. Use the link in your email to verify the account and continue to your workspace.</p><div className="result-email">{email}</div><p className="transient-note">Cloud recorded your use case, first-form choice, and team size with the provisioning request. Hoja’s workspace profile still needs to load these preferences after handoff.</p></section></main>
  if (status === 'pending') return <main className="signup-page"><header className="signup-brand"><span className="hoja-logo">h</span><span>Hoja <small>by Undakit</small></span></header><section className="signup-result"><span className="result-mark pending-mark"><LoaderCircle size={21}/></span><p className="eyebrow">WORKSPACE SETUP</p><h1>Cloud is preparing your workspace.</h1><p>{busy ? 'Checking setup with Cloud…' : 'Hoja is checking setup with Cloud automatically. You can also check now.'}</p>{error && <p className="signup-error" role="status">{error}</p>}<form onSubmit={submit}><input type="hidden" value={fullName}/><button className="signup-submit" disabled={busy}>{busy ? 'Checking…' : 'Check setup now'} <ArrowRight size={16}/></button></form><p className="transient-note">Hoja reuses the same secure signup request while checking, so it cannot create a second workspace.</p></section></main>

  return <main className="signup-page"><header className="signup-brand"><a className="signup-home" href="/"><span className="hoja-logo">h</span><span>Hoja <small>by Undakit</small></span></a><a href="/login">Have an account? Sign in</a></header><div className="signup-layout"><section className="signup-intro"><h1>Take orders.<br/><em>Get feedback.</em></h1><p>Show customers what you sell and let them order. Use Forms to ask questions and hear what people think.</p><div className="signup-proof"><span>Take orders with a storefront</span><span>Collect answers with Forms</span><span>Start with one or use both</span></div></section><form className="signup-form" onSubmit={submit}>
    <h2>Create your account</h2><p className="form-intro">Choose what you need, then enter your details.</p>
    <fieldset className="signup-choices"><legend>What do you want to set up?</legend><div className="usecase-list">{USE_CASES.map((item) => <label className={`usecase-choice ${useCase === item.id ? 'choice-active' : ''}`} key={item.id}><input type="radio" name="use-case" value={item.id} checked={useCase === item.id} onChange={() => setUseCase(item.id)}/><span><b>{item.label}</b><small>{item.detail}</small></span></label>)}</div></fieldset>
    <div className="signup-fields"><label>Owner name<input autoComplete="name" required maxLength={160} value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Your name"/></label><label>Work email<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@organization.com"/></label><label>Password<input type="password" autoComplete="new-password" required minLength={10} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="10 characters or more"/><small>Use 10 characters or more.</small></label><label>{useCase === 'storefront' ? 'Store name' : 'Workspace name'}<input autoComplete="organization" required maxLength={160} value={workspace} onChange={(event) => setWorkspace(event.target.value)} placeholder={useCase === 'storefront' ? 'Your store' : 'Your organization'}/></label></div>
    <div className="signup-fields extra-fields">{useCase !== 'storefront' ? <label>{useCase === 'both' ? 'First form' : 'Your first form'}<select value={starter} onChange={(event) => setStarter(event.target.value as Starter)}><option value="feedback">Customer feedback</option><option value="onboarding">Customer onboarding</option><option value="blank">Start blank</option></select></label> : <p className="signup-setup-note">After signup, add your products and choose how customers can order.</p>}<label>Team size <span className="optional">Optional</span><select value={teamSize} onChange={(event) => setTeamSize(event.target.value)}><option value="">Choose later</option><option value="1">Just me</option><option value="2-10">2–10 people</option><option value="11-50">11–50 people</option><option value="51-100">51–100 people</option><option value="100+">More than 100</option></select></label>{useCase === 'both' && <p className="signup-setup-note">You can add products to your storefront after signup.</p>}</div>
    <label className="consent"><input type="checkbox" required checked={accepted} onChange={(event) => setAccepted(event.target.checked)}/><span>I agree to send my details to Undakit to create my account and workspace. This does not sign me up for marketing emails.</span></label>
    {error && <p className="signup-error" role="alert">{error}</p>}
    <button className="signup-submit" disabled={busy}>{busy ? <><LoaderCircle size={16} className="spin"/> Creating your workspace…</> : <>{useCase === 'storefront' ? 'Create storefront' : useCase === 'both' ? 'Create Forms and Storefront' : 'Create Forms workspace'} <ArrowRight size={16}/></>}</button><p className="secure-note"><LockKeyhole size={13}/> Your password goes straight to Undakit Cloud. Hoja does not store it.</p>
  </form></div><footer className="signup-footer">Hoja by Undakit</footer></main>
}
