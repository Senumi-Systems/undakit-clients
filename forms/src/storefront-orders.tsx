import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, LoaderCircle, PackageCheck, Phone, RefreshCw, Search, ShoppingBag, WalletCards } from 'lucide-react'
import ConfirmDialog from './confirm-dialog'
import { currentTenantID, engine } from './engine'
import { subscribeToStorefrontOrderChanges } from './storefront-realtime'
import type { PaymentIntent } from './engine'
import type { StorefrontRecord } from './storefront-records'

type OrderStatus = 'Submitted' | 'Processing' | 'Ready' | 'Completed' | 'Cancelled'
type Order = StorefrontRecord & {
  reference?: string; creation?: string; modified?: string; total?: number | string; currency?: string
  contact_name?: string; contact_phone?: string; fulfilment_method?: string; fulfilment_address?: string
  payment_status?: string; evidence?: string; status?: string; flow_id?: string; flow_version?: number
  customer_answers_json?: unknown; items_json?: unknown
}
type Flow = StorefrontRecord & { flow_id?: string; flow_version?: number; fields_json?: unknown }
type StorefrontSettings = StorefrontRecord & { payment_account_id?: string }
type OrderItem = { product_id?: string; name?: string; pack_label?: string; quantity?: number; unit_price?: number; line_total?: number }
type Answers = Record<string, unknown>
type PaymentGroupKey = 'pending' | 'paid' | 'failed' | 'refunded'
type Filter = 'all' | PaymentGroupKey
type SortField = 'order' | 'customer' | 'items' | 'total' | 'status' | 'placed'

const PAGE_SIZE = 100
const TABLE_PAGE_SIZE = 50
const statusLabel = (status: string) => status === 'Submitted' ? 'New' : status === 'Processing' ? 'In progress' : status || 'New'
const statusClass = (status: string) => status === 'Completed' ? 'is-completed' : status === 'Cancelled' ? 'is-cancelled' : status === 'Ready' ? 'is-ready' : status === 'Processing' ? 'is-active' : 'is-new'
const paymentGroupKey = (status?: string): PaymentGroupKey => status === 'Succeeded' || status === 'Paid' ? 'paid' : status === 'Failed' ? 'failed' : status === 'Refunded' ? 'refunded' : 'pending'
const paymentGroupLabel = (key: PaymentGroupKey) => ({ pending: 'Awaiting payment', paid: 'Paid', failed: 'Payment failed', refunded: 'Refunded' })[key]
const asObject = (value: unknown): Answers => {
  if (typeof value === 'string') { try { return asObject(JSON.parse(value) as unknown) } catch { return {} } }
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Answers : {}
}
const asItems = (value: unknown): OrderItem[] => {
  if (typeof value === 'string') { try { return asItems(JSON.parse(value) as unknown) } catch { return [] } }
  return Array.isArray(value) ? value as OrderItem[] : []
}
const asFields = (value: unknown): Array<{ id: string; label: string }> => {
  if (typeof value === 'string') { try { return asFields(JSON.parse(value) as unknown) } catch { return [] } }
  return Array.isArray(value) ? value.filter((item): item is { id: string; label: string } => Boolean(item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string' && typeof (item as { label?: unknown }).label === 'string')) : []
}
const money = (amount: unknown, currency = 'KES') => {
  const value = Number(amount)
  if (!Number.isFinite(value)) return '—'
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(value) }
  catch { return `${currency} ${value.toLocaleString()}` }
}
const dateLabel = (value: unknown) => {
  if (typeof value !== 'string' || !value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}
const safeStatus = (value: string): OrderStatus => ['Submitted', 'Processing', 'Ready', 'Completed', 'Cancelled'].includes(value) ? value as OrderStatus : 'Submitted'
const terminalPaymentStates = new Set(['confirmed', 'failed', 'cancelled', 'expired'])
const paymentStateLabel = (state: string) => ({ created: 'Starting', submitting: 'Sending prompt', pending: 'Waiting for customer', unknown: 'Status not confirmed', confirmed: 'Payment verified', failed: 'Payment failed', cancelled: 'Prompt cancelled', expired: 'Prompt expired' }[state] || 'Status not confirmed')
const isPaymentSucceeded = (status?: string) => status === 'Succeeded' || status === 'Paid'
const orderPaymentLabel = (intent: Pick<PaymentIntent, 'state'> | null, status?: string, orderStatus?: OrderStatus) => {
  if (intent) return paymentStateLabel(intent.state)
  if (isPaymentSucceeded(status)) return 'Paid'
  if (status === 'Failed') return 'Payment failed'
  if (status === 'Cancelled') return 'Payment cancelled'
  if (status === 'Expired') return 'Prompt expired'
  return orderStatus === 'Completed' && paymentGroupKey(status) === 'pending' ? 'Unpaid' : 'Awaiting payment'
}
const orderPaymentClass = (intent: Pick<PaymentIntent, 'state'> | null, status?: string) => {
  if (intent?.state === 'confirmed' || isPaymentSucceeded(status)) return 'is-completed'
  if (intent?.state === 'failed' || status === 'Failed') return 'is-cancelled'
  if (intent?.state === 'pending' || intent?.state === 'submitting' || !intent) return 'is-pending'
  return 'is-new'
}
const standardAnswerKeys = new Set(['contact_name', 'contact_phone', 'contact_email', 'delivery_method', 'fulfilment_method', 'fulfillment_method', 'address', 'fulfilment_address', 'fulfillment_address'])
const humanizeAnswerKey = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
const normalizeKenyanPhone = (value: string) => {
  let digits = value.trim().replace(/[^\d+]/g, '')
  if (digits.startsWith('+')) digits = digits.slice(1)
  if (digits.startsWith('0')) digits = `254${digits.slice(1)}`
  else if (/^[17]\d{8}$/.test(digits)) digits = `254${digits}`
  return /^254[17]\d{8}$/.test(digits) ? digits : ''
}
const paymentAttemptStorageKey = (orderName: string) => `hoja-order-payment:${currentTenantID()}:${orderName}`
const readPaymentAttempt = (orderName: string): { id: string; state: string; key: string } | null => {
  try {
    const value = localStorage.getItem(paymentAttemptStorageKey(orderName))
    if (!value) return null
    const parsed = JSON.parse(value) as { id?: unknown; state?: unknown }
    return typeof parsed.id === 'string' || typeof (parsed as { key?: unknown }).key === 'string'
      ? { id: typeof parsed.id === 'string' ? parsed.id : '', state: typeof parsed.state === 'string' ? parsed.state : 'unknown', key: typeof (parsed as { key?: unknown }).key === 'string' ? String((parsed as { key: string }).key) : '' }
      : null
  } catch { return null }
}
const savePaymentAttempt = (orderName: string, intent: PaymentIntent) => {
  try { localStorage.setItem(paymentAttemptStorageKey(orderName), JSON.stringify({ id: intent.id, state: intent.state })) } catch { /* Status remains available for this page session. */ }
}
const savePaymentRequestKey = (orderName: string, key: string) => {
  try { localStorage.setItem(paymentAttemptStorageKey(orderName), JSON.stringify({ id: '', state: 'submitting', key })) } catch { /* Idempotency is still enforced for this page session. */ }
}

async function loadOrders(): Promise<Order[]> {
  const rows: Order[] = []
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await engine.listRecords<Order>('Sales Order', [], PAGE_SIZE, offset, 'creation desc')
    rows.push(...page)
    if (page.length < PAGE_SIZE) return rows
  }
}

export default function StorefrontOrders() {
  const [orders, setOrders] = useState<Order[]>([])
  const [flows, setFlows] = useState<Flow[]>([])
  const [settings, setSettings] = useState<StorefrontSettings | null>(null)
  const [selectedName, setSelectedName] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [savingName, setSavingName] = useState('')
  const [actionError, setActionError] = useState('')
  const [paymentIntent, setPaymentIntent] = useState<PaymentIntent | null>(null)
  const [paymentRequestKey, setPaymentRequestKey] = useState('')
  const [paymentPhone, setPaymentPhone] = useState('')
  const [paymentBusy, setPaymentBusy] = useState(false)
  const [confirmCancelOrder, setConfirmCancelOrder] = useState(false)
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState<{ field: SortField; descending: boolean }>({ field: 'placed', descending: true })

  const refresh = useCallback(async (quiet = false) => {
    quiet ? setRefreshing(true) : setLoading(true)
    setError('')
    try {
      const [nextOrders, nextFlows, nextSettings] = await Promise.all([
        loadOrders(),
        engine.listRecords<Flow>('Customer Flow', [['status', '=', 'published']], 100),
        engine.listRecords<StorefrontSettings>('Storefront Settings', [], 10),
      ])
      setOrders(nextOrders)
      setFlows(nextFlows)
      setSettings(nextSettings.find((item) => item.storefront_slug) || nextSettings[0] || null)
      setSelectedName((current) => current && nextOrders.some((order) => order.name === current) ? current : '')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Orders could not be loaded. Try again.')
    } finally { setLoading(false); setRefreshing(false) }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  useEffect(() => {
    let refreshTimer: number | undefined
    const unsubscribe = subscribeToStorefrontOrderChanges(() => {
      window.clearTimeout(refreshTimer)
      refreshTimer = window.setTimeout(() => {
        void loadOrders().then(setOrders).catch(() => {
          // Keep the last visible orders; the next realtime event or manual refresh retries.
        })
      }, 120)
    })
    return () => {
      window.clearTimeout(refreshTimer)
      unsubscribe()
    }
  }, [])

  const counts = useMemo(() => ({
    all: orders.length,
    pending: orders.filter((order) => paymentGroupKey(order.payment_status) === 'pending').length,
    paid: orders.filter((order) => paymentGroupKey(order.payment_status) === 'paid').length,
    failed: orders.filter((order) => paymentGroupKey(order.payment_status) === 'failed').length,
    refunded: orders.filter((order) => paymentGroupKey(order.payment_status) === 'refunded').length,
  }), [orders])

  const visibleOrders = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase()
    return orders.filter((order) => {
      if (filter !== 'all' && paymentGroupKey(order.payment_status) !== filter) return false
      if (!normalizedQuery) return true
      const items = asItems(order.items_json)
      const answers = asObject(order.customer_answers_json)
      const searchable = [order.reference, order.name, order.contact_name, order.contact_phone, ...items.map((item) => item.name), ...Object.values(answers)].join(' ').toLocaleLowerCase()
      return searchable.includes(normalizedQuery)
    })
  }, [orders, query, filter])
  const sortedOrders = useMemo(() => [...visibleOrders].sort((left, right) => {
    const itemCount = (order: Order) => asItems(order.items_json).reduce((total, item) => total + (Number(item.quantity) || 0), 0)
    const value = (order: Order): string | number => {
      if (sort.field === 'order') return String(order.reference || order.name || '').toLocaleLowerCase()
      if (sort.field === 'customer') return String(order.contact_name || '').toLocaleLowerCase()
      if (sort.field === 'items') return itemCount(order)
      if (sort.field === 'total') return Number(order.total) || 0
      if (sort.field === 'status') return statusLabel(safeStatus(String(order.status || 'Submitted'))).toLocaleLowerCase()
      return new Date(order.creation || order.modified || '').getTime() || 0
    }
    const a = value(left); const b = value(right)
    const compare = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b))
    return sort.descending ? -compare : compare
  }), [visibleOrders, sort])
  const totalPages = Math.max(1, Math.ceil(sortedOrders.length / TABLE_PAGE_SIZE))
  const pageOrders = sortedOrders.slice(page * TABLE_PAGE_SIZE, (page + 1) * TABLE_PAGE_SIZE)

  const toggleSort = (field: SortField) => {
    setSort((current) => current.field === field ? { field, descending: !current.descending } : { field, descending: false })
    setPage(0)
  }

  useEffect(() => { setPage(0) }, [filter, query])
  useEffect(() => { if (page >= totalPages) setPage(Math.max(0, totalPages - 1)) }, [page, totalPages])

  const selected = orders.find((order) => order.name === selectedName)
  useEffect(() => {
    if (!selected) { setPaymentIntent(null); setPaymentPhone(''); setPaymentRequestKey(''); return }
    setPaymentPhone(selected.contact_phone || '')
    const attempt = readPaymentAttempt(selected.name)
    setPaymentRequestKey(attempt?.key || '')
    const intentID = attempt?.id
    if (!intentID) { setPaymentIntent(null); return }
    let active = true
    setPaymentIntent({ id: intentID, state: attempt?.state || 'unknown', provider: 'daraja', amount: String(selected.total || ''), currency: String(selected.currency || 'KES'), contact: selected.contact_phone, source_doctype: 'Sales Order', source_id: selected.name })
    void engine.getPayment(intentID).then(async (latest) => {
      if (!active) return
      setPaymentIntent(latest)
      savePaymentAttempt(selected.name, latest)
      if (latest.state === 'confirmed' && !isPaymentSucceeded(selected.payment_status)) {
        const updated = await engine.updateRecord<Order>('Sales Order', selected.name, { payment_status: 'Succeeded', evidence: latest.provider_reference || selected.evidence || '' })
        if (active) setOrders((current) => current.map((item) => item.name === selected.name ? { ...item, ...updated, payment_status: 'Succeeded', evidence: latest.provider_reference || item.evidence } : item))
      }
    }).catch(() => { /* Keep the saved intent state visible when the status service is temporarily unavailable. */ })
    return () => { active = false }
  }, [selected?.name])
  const selectedItems = selected ? asItems(selected.items_json) : []
  const selectedAnswers = selected ? asObject(selected.customer_answers_json) : {}
  const selectedFlow = selected ? flows.find((flow) => flow.flow_id === selected.flow_id && Number(flow.flow_version) === Number(selected.flow_version)) : undefined
  const answerLabels = new Map(asFields(selectedFlow?.fields_json).map((field) => [field.id, field.label]))
  const additionalAnswers = Object.entries(selectedAnswers).filter(([key]) => !standardAnswerKeys.has(key.toLowerCase()))

  const updateStatus = async (order: Order, nextStatus: OrderStatus) => {
    if (safeStatus(String(order.status || 'Submitted')) === nextStatus) return
    setSavingName(order.name); setActionError('')
    const previousStatus = safeStatus(String(order.status || 'Submitted'))
    setOrders((current) => current.map((item) => item.name === order.name ? { ...item, status: nextStatus } : item))
    try {
      const updated = await engine.updateRecord<Order>('Sales Order', order.name, { status: nextStatus })
      setOrders((current) => current.map((item) => item.name === order.name ? { ...item, ...updated, status: nextStatus } : item))
    } catch (cause) {
      setOrders((current) => current.map((item) => item.name === order.name ? { ...item, status: previousStatus } : item))
      setActionError(cause instanceof Error ? cause.message : 'Order status could not be updated. Try again.')
    } finally { setSavingName('') }
  }

  const checkPayment = async (intentID: string, poll = false) => {
    setPaymentBusy(true); setActionError('')
    try {
      let latest = await engine.getPayment(intentID)
      setPaymentIntent(latest)
      if (selected) savePaymentAttempt(selected.name, latest)
      // The POST response is never treated as payment confirmation. The Engine
      // GET reconciles against provider state and is the source for this UI.
      const deadline = Date.now() + (poll ? 45_000 : 0)
      while (poll && ['created', 'submitting', 'pending'].includes(latest.state) && Date.now() < deadline) {
        await new Promise((resolve) => window.setTimeout(resolve, 2500))
        latest = await engine.getPayment(intentID)
        setPaymentIntent(latest)
        if (selected) savePaymentAttempt(selected.name, latest)
      }
      if (latest.state === 'confirmed' && selected && !isPaymentSucceeded(selected.payment_status)) {
        const updated = await engine.updateRecord<Order>('Sales Order', selected.name, { payment_status: 'Succeeded', evidence: latest.provider_reference || selected.evidence || '' })
        setOrders((current) => current.map((item) => item.name === selected.name ? { ...item, ...updated, payment_status: 'Succeeded', evidence: latest.provider_reference || item.evidence } : item))
      }
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Payment status could not be checked. Try again.')
    } finally { setPaymentBusy(false) }
  }

  const sendPaymentPrompt = async (order: Order) => {
    if (safeStatus(String(order.status || 'Submitted')) === 'Cancelled') { setActionError('Cancelled orders cannot receive an M-Pesa prompt.'); return }
    const accountID = String(settings?.payment_account_id || '').trim()
    const contact = normalizeKenyanPhone(paymentPhone)
    const amount = Number(order.total)
    const currency = String(order.currency || 'KES').toUpperCase()
    if (!accountID) { setActionError('Set a payment account in Storefront setup before sending an M-Pesa prompt.'); return }
    if (!contact) { setActionError('Enter a valid Kenyan mobile number, such as 0712 345 678.'); return }
    if (currency !== 'KES' || !Number.isSafeInteger(amount) || amount <= 0) { setActionError('M-Pesa prompts require a whole-number amount in KES.'); return }
    if (paymentIntent && !terminalPaymentStates.has(paymentIntent.state)) { setActionError('Check the existing payment prompt before sending another.'); return }
    setPaymentBusy(true); setActionError('')
    try {
      const accounts = await engine.listRecords<StorefrontRecord>('Payment Account', [['name', '=', accountID]], 1)
      const account = accounts.find((item) => item.name === accountID)
      if (!account || !['1', 'true'].includes(String(account.enabled).toLowerCase())) {
        throw new Error('The saved Storefront payment account is missing or disabled. Update the payment account in Storefront setup before sending a prompt.')
      }
      const saved = readPaymentAttempt(order.name)
      const key = paymentRequestKey || saved?.key || `storefront-order-${order.name}-${crypto.randomUUID()}`
      setPaymentRequestKey(key)
      savePaymentRequestKey(order.name, key)
      const intent = await engine.requestPayment({ amount: String(amount), currency, contact, source_doctype: 'Sales Order', source_id: order.name, payment_method_id: accountID, purpose: `Storefront order ${order.reference || order.name}` }, key)
      // Keep the intent ID so refreshes and retries check the same provider
      // request instead of silently creating a duplicate prompt.
      setPaymentIntent(intent)
      setPaymentRequestKey('')
      savePaymentAttempt(order.name, intent)
      await checkPayment(intent.id, true)
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'The M-Pesa prompt could not be started. Check the order before retrying.')
    } finally { setPaymentBusy(false) }
  }

  const filterOptions: Array<{ id: Filter; label: string; count: number }> = [
    { id: 'all', label: 'All orders', count: counts.all }, { id: 'pending', label: 'Awaiting payment', count: counts.pending },
    { id: 'paid', label: 'Paid', count: counts.paid }, { id: 'failed', label: 'Failed', count: counts.failed },
    { id: 'refunded', label: 'Refunded', count: counts.refunded },
  ]

  const nextAction = (status: OrderStatus): { label: string; next: OrderStatus; icon: typeof PackageCheck } | null => {
    if (status === 'Submitted') return { label: 'Start processing', next: 'Processing', icon: PackageCheck }
    if (status === 'Processing') return { label: 'Mark ready', next: 'Ready', icon: Check }
    if (status === 'Ready') return { label: 'Complete order', next: 'Completed', icon: Check }
    return null
  }

  if (selected) {
    const status = safeStatus(String(selected.status || 'Submitted'))
    const action = nextAction(status)
    const paymentLabel = orderPaymentLabel(paymentIntent, selected.payment_status, status)
    const paymentClass = orderPaymentClass(paymentIntent, selected.payment_status)
    const receivedAt = dateLabel(selected.creation)
    const promptLabel = `Send ${money(selected.total, selected.currency)} prompt`
    const paymentMessage = paymentIntent?.state === 'pending'
      ? 'Prompt sent. Waiting for the customer to enter their PIN.'
      : paymentIntent?.state === 'submitting' || paymentIntent?.state === 'created'
        ? 'Sending the M-Pesa prompt. Check the status before trying again.'
        : paymentIntent?.state === 'confirmed' || isPaymentSucceeded(selected.payment_status)
          ? 'Payment verified by M-Pesa.'
          : paymentIntent?.state === 'failed'
            ? 'Payment was not confirmed. You can retry with this number or change it.'
            : paymentIntent?.state === 'cancelled'
              ? 'The customer cancelled the prompt. You can send another.'
              : paymentIntent?.state === 'expired'
                ? 'The prompt expired. You can send another.'
                : paymentIntent?.state === 'unknown'
                  ? 'Payment status is not confirmed yet. Check again before taking action.'
                  : 'No M-Pesa prompt has been sent for this order yet.'
    return <section className="store-orders" aria-label="Order details">
      <div className="store-orders-detail-top"><button className="store-orders-back" onClick={() => { setSelectedName(''); setActionError('') }}><ArrowLeft size={16}/> Back to orders</button><button className="store-orders-refresh store-orders-detail-refresh" disabled={refreshing} onClick={() => void refresh(true)} aria-label="Refresh order"><RefreshCw size={15} className={refreshing ? 'store-orders-spin' : ''}/></button></div>
      <div className="store-orders-detail-heading"><div><p className="store-orders-kicker">ORDER DETAILS</p><h2>{selected.reference || selected.name}</h2>{receivedAt && <p>{receivedAt}</p>}</div><div className="store-orders-detail-statuses"><span className={`store-order-status ${statusClass(status)}`}>Order · {statusLabel(status)}</span><span className={`store-order-status ${paymentClass}`}>{paymentLabel}</span></div></div>
      {actionError && <p className="store-orders-error" role="alert">{actionError}</p>}
      <div className="store-orders-detail-grid">
        <article className="store-orders-detail-main">
          <section className="store-orders-detail-section store-orders-items-section"><div className="store-orders-section-heading"><h3>Items</h3><span>{selectedItems.reduce((total, item) => total + (Number(item.quantity) || 0), 0)} item{selectedItems.reduce((total, item) => total + (Number(item.quantity) || 0), 0) === 1 ? '' : 's'}</span></div>
            {selectedItems.length ? <div className="store-orders-items">{selectedItems.map((item, index) => <div className="store-orders-item" key={`${item.product_id || item.name}-${index}`}><span className="store-orders-item-mark"><ShoppingBag size={16}/></span><span className="store-orders-item-name"><b>{item.name || 'Item'}</b><small>{item.pack_label || 'Standard'} · Qty {Number(item.quantity) || 0}</small></span><span className="store-orders-item-price">{money(item.line_total, selected.currency)}</span></div>)}</div> : <p className="store-orders-muted">No item details were saved for this order.</p>}
            <div className="store-orders-total"><span>Total</span><b>{money(selected.total, selected.currency)}</b></div>
          </section>
          {additionalAnswers.length > 0 && <section className="store-orders-detail-section store-orders-additional-section"><h3>Additional details</h3><dl className="store-orders-answers">{additionalAnswers.map(([key, value]) => <div key={key}><dt>{answerLabels.get(key) || humanizeAnswerKey(key)}</dt><dd>{typeof value === 'string' || typeof value === 'number' ? String(value) : JSON.stringify(value)}</dd></div>)}</dl></section>}
        </article>
        <aside className="store-orders-detail-aside">
          <section className="store-orders-detail-section store-orders-customer-section"><h3>Customer</h3><p className="store-orders-customer-name">{selected.contact_name || String(selectedAnswers.contact_name || 'Customer')}</p>{selected.contact_phone && <a className="store-orders-phone" href={`tel:${encodeURIComponent(selected.contact_phone)}`}><Phone size={14}/>{selected.contact_phone}</a>}<div className="store-orders-fulfilment"><b>Fulfilment</b><span>{selected.fulfilment_method || String(selectedAnswers.delivery_method || 'Not specified')}</span>{selected.fulfilment_address && <small>{selected.fulfilment_address}</small>}</div></section>
          <section className="store-orders-detail-section store-orders-payment-card"><div className="store-orders-payment-heading"><span className="store-orders-payment-icon"><WalletCards size={16}/></span><h3>Payment</h3></div>
            <p className="store-orders-muted">{paymentIntent?.provider_reference ? `M-Pesa receipt ${paymentIntent.provider_reference}` : paymentIntent?.failure_reason || paymentMessage}</p>
            {!isPaymentSucceeded(selected.payment_status) && <div className="store-orders-payment-action">
              {paymentIntent?.state === 'confirmed' ? <button type="button" className="store-orders-primary-action" disabled={paymentBusy} onClick={() => void checkPayment(paymentIntent.id)}>{paymentBusy ? <LoaderCircle size={15} className="store-orders-spin"/> : <Check size={15}/>} Record verified payment</button> : !paymentIntent || terminalPaymentStates.has(paymentIntent.state) ? <><label htmlFor="store-order-payment-phone">Customer M-Pesa number</label><input id="store-order-payment-phone" type="tel" autoComplete="tel" value={paymentPhone} onChange={(event) => setPaymentPhone(event.target.value)} placeholder="0712 345 678" disabled={paymentBusy}/><button type="button" className="store-orders-primary-action" disabled={paymentBusy} onClick={() => void sendPaymentPrompt(selected)}>{paymentBusy ? <LoaderCircle size={15} className="store-orders-spin"/> : <WalletCards size={15}/>} {promptLabel}</button></> : <button type="button" className="store-orders-primary-action" disabled={paymentBusy} onClick={() => void checkPayment(paymentIntent.id, true)}>{paymentBusy ? <LoaderCircle size={15} className="store-orders-spin"/> : <RefreshCw size={15}/>} Check payment status</button>}
            </div>}
          </section>
          <section className="store-orders-detail-section store-orders-actions"><h3>Next step</h3>{action ? <button type="button" className={`store-orders-primary-action ${isPaymentSucceeded(selected.payment_status) ? '' : 'is-secondary'}`} disabled={savingName === selected.name} onClick={() => void updateStatus(selected, action.next)}>{savingName === selected.name ? <LoaderCircle size={15} className="store-orders-spin"/> : <action.icon size={15}/>} {savingName === selected.name ? 'Saving…' : action.label}</button> : <p className="store-orders-muted">This order is {status.toLocaleLowerCase()}.</p>}{status !== 'Cancelled' && status !== 'Completed' && <button type="button" className="store-orders-cancel-action" disabled={savingName === selected.name} onClick={() => setConfirmCancelOrder(true)}>Cancel order</button>}</section>
        </aside>
      </div>
      <ConfirmDialog open={confirmCancelOrder} title="Cancel this order?" description={`Cancel order ${selected.reference || selected.name}? The customer’s order will be marked cancelled.`} confirmLabel="Cancel order" onCancel={() => setConfirmCancelOrder(false)} onConfirm={() => { setConfirmCancelOrder(false); void updateStatus(selected, 'Cancelled') }}/>
    </section>
  }

  return <section className="store-orders" aria-label="Storefront orders">
    <div className="store-orders-heading"><div><h2>Orders</h2><p>Review customer orders and keep their progress up to date.</p></div><button className="store-orders-refresh" onClick={() => void refresh(true)} disabled={loading || refreshing}><RefreshCw size={15} className={refreshing ? 'store-orders-spin' : ''}/> Refresh</button></div>
    {!loading && !error && orders.length > 0 && <>
      <div className="store-orders-filter-row" role="group" aria-label="Filter orders by payment status">{filterOptions.map((option) => <button key={option.id} type="button" aria-pressed={filter === option.id} className={filter === option.id ? 'active' : ''} onClick={() => setFilter(option.id)}>{option.label}<span>{option.count}</span></button>)}</div>
      <label className="store-orders-search"><Search size={16}/><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search orders, customers, or items" aria-label="Search orders, customers, or items"/><kbd>⌕</kbd></label>
    </>}
    {loading && <div className="store-orders-skeleton" role="status" aria-label="Loading orders">{[0,1,2,3,4].map((row) => <div key={row}><i/><span/><span/><span/><b/></div>)}</div>}
    {error && <div className="store-orders-empty store-orders-empty-error"><h3>Orders didn’t load</h3><p>{error}</p><button className="secondary" onClick={() => void refresh()}>Try again</button></div>}
    {!loading && !error && orders.length === 0 && <div className="store-orders-empty"><span className="store-orders-empty-icon"><ShoppingBag size={20}/></span><h3>No orders yet</h3><p>New orders from your published storefront will appear here.</p></div>}
    {!loading && !error && orders.length > 0 && visibleOrders.length === 0 && <div className="store-orders-empty store-orders-no-results"><h3>No matching orders</h3><p>Try another search or choose a different status.</p><button className="secondary" onClick={() => { setQuery(''); setFilter('all') }}>Clear filters</button></div>}
    {!loading && !error && pageOrders.length > 0 && <div className="store-orders-table-wrap">
      <table className="store-orders-table"><thead><tr>{([{ field: 'order', label: 'Order' }, { field: 'customer', label: 'Customer' }, { field: 'items', label: 'Items' }, { field: 'total', label: 'Total' }, { field: 'status', label: 'Status' }, { field: 'placed', label: 'Placed' }] as const).map(({ field, label }) => <th key={field} aria-sort={sort.field === field ? sort.descending ? 'descending' : 'ascending' : 'none'}><button type="button" className="store-orders-sort" onClick={() => toggleSort(field)}>{label}{sort.field === field && <span aria-hidden="true">{sort.descending ? ' ↓' : ' ↑'}</span>}</button></th>)}<th>M-Pesa code</th><th>Details</th></tr></thead>
        <tbody>{pageOrders.map((order) => { const status = safeStatus(String(order.status || 'Submitted')); const items = asItems(order.items_json); const itemCount = items.reduce((total, item) => total + (Number(item.quantity) || 0), 0); return <tr key={order.name} tabIndex={0} aria-label={`Open order ${order.reference || order.name}`} onClick={() => setSelectedName(order.name)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedName(order.name) } }}><td><b>{order.reference || order.name}</b><small>{order.fulfilment_method || 'Fulfilment not set'}</small></td><td><b>{order.contact_name || 'Customer'}</b><small>{order.contact_phone || 'No phone provided'}</small></td><td>{itemCount} item{itemCount === 1 ? '' : 's'}</td><td className="store-orders-money">{money(order.total, order.currency)}</td><td><span className={`store-order-status ${statusClass(status)}`}>{statusLabel(status)}</span></td><td className="store-orders-date">{dateLabel(order.creation)}</td><td className="store-orders-code">{order.evidence || '—'}</td><td><ChevronRight size={16}/></td></tr> })}</tbody>
      </table>
      <div className="store-orders-mobile-list">{pageOrders.map((order) => { const status = safeStatus(String(order.status || 'Submitted')); const items = asItems(order.items_json); const itemCount = items.reduce((total, item) => total + (Number(item.quantity) || 0), 0); const received = dateLabel(order.creation); const attempt = readPaymentAttempt(order.name); return <button type="button" className="store-product-row store-orders-mobile-card" key={order.name} onClick={() => setSelectedName(order.name)}><span className="store-product-placeholder store-orders-row-mark"><ShoppingBag size={19}/></span><span className="store-product-row-copy"><b>{order.reference || order.name}</b><small>{[order.contact_name || 'Customer', `${itemCount} item${itemCount === 1 ? '' : 's'}`, money(order.total, order.currency), received].filter(Boolean).join(' · ')}</small><span className="store-orders-mobile-card-statuses"><span className={`store-product-state ${statusClass(status)}`}>{statusLabel(status)}</span><span className={`store-product-state ${orderPaymentClass(attempt, order.payment_status)}`}>{orderPaymentLabel(attempt, order.payment_status, status)}</span></span>{order.evidence && <small className="store-orders-mobile-code">M-Pesa code: {order.evidence}</small>}</span><ChevronRight size={16} aria-hidden="true"/></button> })}</div>
    </div>}
    {!loading && !error && pageOrders.length > 0 && totalPages > 1 && <div className="store-orders-pagination"><p className="store-orders-count">Showing {page * TABLE_PAGE_SIZE + 1}–{Math.min((page + 1) * TABLE_PAGE_SIZE, visibleOrders.length)} of {visibleOrders.length} orders</p><div><button type="button" disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))}><ChevronLeft size={15}/> Previous</button><span>{page + 1} / {totalPages}</span><button type="button" disabled={page + 1 >= totalPages} onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}>Next <ChevronRight size={15}/></button></div></div>}
  </section>
}
