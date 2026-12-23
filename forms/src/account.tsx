import { useEffect, useState } from 'react'
import { ArrowLeft, CreditCard, LogOut, UserRound } from 'lucide-react'
import { engine, type WorkspaceUser } from './engine'
import './account.css'

type Billing = {
  state?: string
  plan?: { name?: string; code?: string; currency?: string; monthly_price_minor?: number }
  subscription?: { status?: string; trial_ends_at?: string; current_period_end?: string }
  workspaces_used?: number
  billing_email?: string
  paybill?: string
  usage?: { records?: { used: number; limit: number }; storage_bytes?: { used: number; limit: number } }
  invoices?: Array<{ invoice_number?: string; amount?: { currency?: string; amount_minor?: number }; due_date?: string; status?: string }>
}

export default function AccountWorkspace({ page, onPage, onBack }: { page: 'profile'|'billing'; onPage: (page: 'profile'|'billing') => void; onBack: () => void }) {
  const [user, setUser] = useState<WorkspaceUser | null>(null)
  const [billing, setBilling] = useState<Billing | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true); setError('')
    if (page === 'profile') {
      engine.currentUser().then((value) => { if (active) setUser(value) }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Profile could not be loaded.') }).finally(() => { if (active) setLoading(false) })
    } else {
      fetch('/api/cloud/billing', { credentials: 'include', headers: { Accept: 'application/json' } }).then(async (response) => {
        const value = await response.json().catch(() => ({})) as Billing & { error?: string }
        if (!response.ok) throw new Error(value.error || (response.status === 401 ? 'Sign in again to view billing.' : 'Billing could not be loaded.'))
        return value
      }).then((value) => { if (active) setBilling(value) }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Billing could not be loaded.') }).finally(() => { if (active) setLoading(false) })
    }
    return () => { active = false }
  }, [page])

  const logout = async () => {
    try { await fetch('/api/cloud/auth/signout', { method: 'POST', credentials: 'include' }) } catch { /* Engine session is still revoked below. */ }
    try { await engine.logout() } finally { location.assign('/login') }
  }
  const monthly = billing?.plan?.monthly_price_minor == null ? '' : `${billing.plan.currency || 'KES'} ${(billing.plan.monthly_price_minor / 100).toLocaleString()}`

  return <section className="account-workspace">
    <div className="account-heading"><button className="back" onClick={onBack}><ArrowLeft size={16}/> Workspace</button><p className="eyebrow">ACCOUNT</p><h1>{page === 'billing' ? 'Billing' : 'Profile'}</h1><p>Manage your Hoja account and subscription.</p></div>
    <nav className="account-tabs" aria-label="Account pages"><button className={page === 'profile' ? 'active' : ''} onClick={() => onPage('profile')}><UserRound size={15}/> Profile</button><button className={page === 'billing' ? 'active' : ''} onClick={() => onPage('billing')}><CreditCard size={15}/> Billing</button></nav>
    {loading ? <p className="account-loading" role="status">Loading account…</p> : error ? <div className="account-card"><p role="alert">{error}</p>{page === 'billing' && <a className="secondary" href="/login">Sign in again</a>}</div> : page === 'profile' ? <div className="account-card"><h2>Account details</h2><dl><dt>Name</dt><dd>{user?.full_name || user?.name || 'Hoja account'}</dd><dt>Email</dt><dd>{user?.email || '—'}</dd></dl><div className="account-actions"><button className="secondary" onClick={() => void logout()}><LogOut size={15}/> Sign out</button></div></div> : <div className="account-card"><h2>Plan and billing</h2><dl><dt>Plan</dt><dd>{billing?.plan?.name || billing?.plan?.code || 'No plan selected'}</dd><dt>Status</dt><dd>{billing?.state || billing?.subscription?.status || '—'}</dd><dt>Price</dt><dd>{monthly || '—'}</dd><dt>Billing email</dt><dd>{billing?.billing_email || '—'}</dd><dt>Workspaces</dt><dd>{billing?.workspaces_used ?? '—'}</dd>{billing?.paybill && <><dt>Paybill</dt><dd>{billing.paybill}</dd></>}</dl><h3>Recent invoices</h3>{billing?.invoices?.length ? <ul>{billing.invoices.slice(0, 5).map((invoice, index) => <li key={`${invoice.invoice_number}-${index}`}>{invoice.invoice_number || 'Invoice'} · {invoice.status || 'Pending'}{invoice.due_date ? ` · Due ${new Date(invoice.due_date).toLocaleDateString()}` : ''}</li>)}</ul> : <p>No invoices yet.</p>}<div className="account-actions"><button className="secondary" onClick={() => void logout()}><LogOut size={15}/> Sign out</button></div></div>}
  </section>
}
