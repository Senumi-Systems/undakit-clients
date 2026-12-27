import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ChevronRight, CircleAlert, RefreshCw, Search, ShoppingBag, UserRound } from 'lucide-react'
import { engine } from './engine'
import type { StorefrontRecord } from './storefront-records'

type Customer = StorefrontRecord & { customer_key?: string; full_name?: string; phone?: string; phone_normalized?: string; email?: string; email_normalized?: string; notes?: string }
type Order = StorefrontRecord & { reference?: string; customer_id?: string; customer_match_status?: string; contact_name?: string; contact_phone?: string; contact_email?: string; payment_status?: string; total?: number | string; currency?: string; status?: string; creation?: string; modified?: string }

async function listAll<T>(doctype: string): Promise<T[]> {
  const rows: T[] = []
  for (let offset = 0; ; offset += 100) {
    const page = await engine.listRecords<T>(doctype, [], 100, offset, 'creation desc')
    rows.push(...page)
    if (page.length < 100) return rows
  }
}

const normalizePhone = (value: string) => {
  let digits = value.replace(/[^0-9]/g, '')
  if (/^0[17]\d{8}$/.test(digits)) digits = `254${digits.slice(1)}`
  if (/^254[17]\d{8}$/.test(digits)) return `+${digits}`
  return `${value.trim().startsWith('+') ? '+' : ''}${digits}`
}
const normalizeEmail = (value: string) => value.trim().toLowerCase()
const orderDate = (order?: Order) => {
  if (!order) return ''
  const value = order.creation || order.modified
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}
const money = (amount: unknown, currency = 'KES') => {
  const value = Number(amount)
  if (!Number.isFinite(value)) return '—'
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(value) }
  catch { return `${currency} ${value.toLocaleString()}` }
}
const paid = (status?: string) => status === 'Succeeded' || status === 'Paid'

export default function StorefrontCustomers() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [selectedID, setSelectedID] = useState('')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState({ full_name: '', phone: '', email: '', notes: '' })
  const [reviewTargets, setReviewTargets] = useState<Record<string, string>>({})
  const [linkingOrder, setLinkingOrder] = useState('')
  const [matchingHistory, setMatchingHistory] = useState(false)

  const refresh = useCallback(async (quiet = false) => {
    quiet ? setRefreshing(true) : setLoading(true)
    setError('')
    try {
      const [nextCustomers, nextOrders] = await Promise.all([listAll<Customer>('Storefront Customer'), listAll<Order>('Sales Order')])
      setCustomers(nextCustomers)
      setOrders(nextOrders)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Customer records could not be loaded.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])
  useEffect(() => { void refresh() }, [refresh])

  const selected = customers.find((customer) => customer.name === selectedID)
  const customerOrders = selected ? orders.filter((order) => order.customer_id === selected.name).sort((a, b) => String(b.creation || b.modified || '').localeCompare(String(a.creation || a.modified || ''))) : []
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    const rows = term ? customers.filter((customer) => `${customer.full_name || ''} ${customer.phone || ''} ${customer.email || ''}`.toLowerCase().includes(term)) : customers
    return [...rows].sort((a, b) => {
      const aLast = orders.find((order) => order.customer_id === a.name)?.creation || ''
      const bLast = orders.find((order) => order.customer_id === b.name)?.creation || ''
      return String(bLast).localeCompare(String(aLast)) || String(a.full_name || '').localeCompare(String(b.full_name || ''))
    })
  }, [customers, orders, query])
  const reviewOrders = orders.filter((order) => order.customer_match_status === 'needs_review')
  const unlinkedOrders = orders.filter((order) => !order.customer_id && order.customer_match_status !== 'needs_review' && Boolean(order.contact_phone || order.contact_email))

  const beginEdit = (customer: Customer) => {
    setDraft({ full_name: customer.full_name || '', phone: customer.phone || '', email: customer.email || '', notes: customer.notes || '' })
    setNotice('')
  }
  const saveCustomer = async () => {
    if (!selected) return
    const phone = draft.phone.trim()
    const email = draft.email.trim()
    const normalizedPhone = normalizePhone(phone)
    const normalizedEmail = normalizeEmail(email)
    const duplicate = customers.find((item) => item.name !== selected.name && ((normalizedPhone && item.phone_normalized === normalizedPhone) || (normalizedEmail && item.email_normalized === normalizedEmail)))
    if (duplicate) { setNotice('Another customer already uses that phone number or email. Review the customer records before saving.'); return }
    setSaving(true)
    setNotice('')
    try {
      const updated = await engine.updateRecord<Customer>('Storefront Customer', selected.name, { full_name: draft.full_name.trim(), phone, phone_normalized: normalizedPhone, email, email_normalized: normalizedEmail, notes: draft.notes.trim() })
      setCustomers((current) => current.map((item) => item.name === selected.name ? { ...item, ...updated } : item))
      setNotice('Customer details saved.')
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : 'Customer details could not be saved.') }
    finally { setSaving(false) }
  }

  const linkOrder = async (order: Order, customerID: string) => {
    if (!customerID) return
    setLinkingOrder(order.name)
    setNotice('')
    try {
      await engine.updateRecord<Order>('Sales Order', order.name, { customer_id: customerID, customer_match_status: 'linked' })
      setOrders((current) => current.map((item) => item.name === order.name ? { ...item, customer_id: customerID, customer_match_status: 'linked' } : item))
      setNotice(`Order ${order.reference || order.name} linked.`)
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : 'The order could not be linked.') }
    finally { setLinkingOrder('') }
  }
  const createSeparateCustomer = async (order: Order) => {
    setLinkingOrder(order.name)
    setNotice('')
    try {
      const phone = String(order.contact_phone || '').trim()
      const email = String(order.contact_email || '').trim()
      const customer = await engine.createRecord<Customer>('Storefront Customer', { customer_key: `review:${order.name}`, full_name: String(order.contact_name || '').trim(), phone, phone_normalized: normalizePhone(phone), email, email_normalized: normalizeEmail(email) }, `hoja-customer-review-${order.name}`)
      await engine.updateRecord<Order>('Sales Order', order.name, { customer_id: customer.name, customer_match_status: 'linked' })
      setCustomers((current) => [customer, ...current])
      setOrders((current) => current.map((item) => item.name === order.name ? { ...item, customer_id: customer.name, customer_match_status: 'linked' } : item))
      setNotice(`Created a separate customer record for ${order.reference || order.name}.`)
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : 'A separate customer record could not be created.') }
    finally { setLinkingOrder('') }
  }
  const matchPastOrders = async () => {
    if (!unlinkedOrders.length) return
    setMatchingHistory(true)
    setNotice('Starting customer matching for past orders…')
    let started = 0
    try {
      for (let offset = 0; offset < unlinkedOrders.length; offset += 8) {
        const batch = unlinkedOrders.slice(offset, offset + 8)
        const results = await Promise.allSettled(batch.map((order) => engine.updateRecord<Order>('Sales Order', order.name, { customer_match_status: 'pending' })))
        started += results.filter((result) => result.status === 'fulfilled').length
      }
      await refresh(true)
      setNotice(`Started matching ${started} past order${started === 1 ? '' : 's'}. Customer records will appear as matching finishes; orders with conflicting details will be listed for review.`)
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : 'Past orders could not be matched.') }
    finally { setMatchingHistory(false) }
  }

  if (selected) return <section className="store-customers" aria-label="Customer details">
    <button type="button" className="store-customer-back" onClick={() => { setSelectedID(''); setNotice('') }}><ArrowLeft size={16}/> Back to customers</button>
    <div className="store-customer-profile-heading"><span className="store-customer-avatar"><UserRound size={22}/></span><div><p className="store-customer-eyebrow">CUSTOMER</p><h2>{selected.full_name || 'Customer'}</h2><p>{customerOrders.length} order{customerOrders.length === 1 ? '' : 's'} · {orderDate(customerOrders[0]) || 'No linked orders yet'}</p></div></div>
    <div className="store-customer-profile-grid">
      <section className="store-customer-panel"><div className="store-customer-panel-heading"><h3>Contact details</h3></div><label>Name<input value={draft.full_name} onChange={(event) => setDraft((current) => ({ ...current, full_name: event.target.value }))}/></label><label>Phone number<input type="tel" autoComplete="tel" value={draft.phone} onChange={(event) => setDraft((current) => ({ ...current, phone: event.target.value }))}/></label><label>Email address<input type="email" autoComplete="email" value={draft.email} onChange={(event) => setDraft((current) => ({ ...current, email: event.target.value }))}/></label><label>Private notes<textarea rows={4} value={draft.notes} onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))}/><small>Notes are visible to this business only.</small></label>{notice && <p className="store-customer-notice" role="status">{notice}</p>}<button type="button" className="store-customer-save" disabled={saving} onClick={() => void saveCustomer()}>{saving ? 'Saving…' : 'Save customer'}</button></section>
      <section className="store-customer-panel store-customer-history"><div className="store-customer-panel-heading"><h3>Order history</h3><span>{customerOrders.length}</span></div>{customerOrders.length ? <div className="store-customer-order-list">{customerOrders.map((order) => <div className="store-customer-order" key={order.name}><span className="store-customer-order-icon"><ShoppingBag size={17}/></span><span><b>{order.reference || order.name}</b><small>{orderDate(order) || 'Date unavailable'} · {order.status || 'New'}</small></span><span className="store-customer-order-total"><b>{money(order.total, order.currency)}</b><small>{paid(order.payment_status) ? 'Paid' : order.payment_status || 'Pending'}</small></span></div>)}</div> : <div className="store-customer-empty"><ShoppingBag size={20}/><p>Linked orders will appear here.</p></div>}</section>
    </div>
  </section>

  return <section className="store-customers" aria-label="Storefront customers">
    <div className="store-customers-heading"><div><h2>Customers</h2><p>Keep customer details and order history together.</p></div><div className="store-customers-heading-actions">{unlinkedOrders.length > 0 && <button type="button" className="store-customers-match" onClick={() => void matchPastOrders()} disabled={matchingHistory}>{matchingHistory ? 'Matching…' : `Link past orders · ${unlinkedOrders.length}`}</button>}<button type="button" className="store-customers-refresh" onClick={() => void refresh(true)} disabled={refreshing || loading || matchingHistory} aria-label="Refresh customers"><RefreshCw size={15} className={refreshing ? 'store-orders-spin' : ''}/></button></div></div>
    {notice && <p className="store-customer-notice" role="status">{notice}</p>}
    {reviewOrders.length > 0 && <section className="store-customer-review"><div className="store-customer-review-heading"><CircleAlert size={17}/><div><b>{reviewOrders.length} order{reviewOrders.length === 1 ? '' : 's'} need a customer match</b><p>Hoja found conflicting contact details, so it left the records separate.</p></div></div>{reviewOrders.map((order) => <details className="store-customer-review-order" key={order.name}><summary>{order.reference || order.name}<ChevronRight size={16}/></summary><p>{[order.contact_name, order.contact_phone, order.contact_email].filter(Boolean).join(' · ') || 'No contact details'}</p><label>Link to an existing customer<select value={reviewTargets[order.name] || ''} onChange={(event) => setReviewTargets((current) => ({ ...current, [order.name]: event.target.value }))}><option value="">Choose a customer</option>{customers.map((customer) => <option key={customer.name} value={customer.name}>{customer.full_name || 'Customer'} · {customer.phone || customer.email || customer.name}</option>)}</select></label><div><button type="button" className="secondary" disabled={!reviewTargets[order.name] || linkingOrder === order.name} onClick={() => void linkOrder(order, reviewTargets[order.name])}>{linkingOrder === order.name ? 'Saving…' : 'Link customer'}</button><button type="button" className="secondary" disabled={linkingOrder === order.name} onClick={() => void createSeparateCustomer(order)}>Create separate record</button></div></details>)}</section>}
    <label className="store-customers-search"><Search size={16}/><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, phone, or email" aria-label="Search customers"/></label>
    {loading && <div className="store-customers-loading" role="status" aria-label="Loading customers">{[0,1,2].map((item) => <div key={item}/>)}</div>}
    {!loading && error && <div className="store-customers-empty" role="alert"><h3>Customers didn’t load</h3><p>{error}</p><button type="button" className="secondary" onClick={() => void refresh()}>Try again</button></div>}
    {!loading && !error && filtered.length > 0 && <div className="store-customers-list">{filtered.map((customer) => { const history = orders.filter((order) => order.customer_id === customer.name); const latest = history.reduce<Order | undefined>((current, order) => !current || String(order.creation || order.modified || '') > String(current.creation || current.modified || '') ? order : current, undefined); const paidTotal = history.filter((order) => paid(order.payment_status)).reduce((sum, order) => sum + (Number(order.total) || 0), 0); return <button type="button" className="store-customer-row" key={customer.name} onClick={() => { setSelectedID(customer.name); beginEdit(customer) }}><span className="store-customer-avatar"><UserRound size={19}/></span><span className="store-customer-row-copy"><b>{customer.full_name || 'Customer'}</b><small>{[customer.phone, customer.email].filter(Boolean).join(' · ') || 'No contact details'}</small><small>{history.length} order{history.length === 1 ? '' : 's'} · Last order {orderDate(latest) || 'not available'} · Paid {money(paidTotal)}</small></span><ChevronRight size={18} aria-hidden="true"/></button> })}</div>}
    {!loading && !error && filtered.length === 0 && <div className="store-customers-empty"><span className="store-customers-empty-icon"><UserRound size={20}/></span><h3>{query ? 'No customers found' : 'Your customer list starts with an order'}</h3><p>{query ? 'Try another name, phone number, or email.' : 'New orders are linked automatically. Add an optional email question to your order flow when you want to keep email alongside a customer’s phone and name.'}</p>{query && <button type="button" className="secondary" onClick={() => setQuery('')}>Clear search</button>}</div>}
  </section>
}
