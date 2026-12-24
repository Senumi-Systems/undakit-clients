import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ChevronRight, LoaderCircle, Phone, RefreshCw, Search, ShoppingBag } from 'lucide-react'
import { engine } from './engine'
import type { StorefrontRecord } from './storefront-records'

type OrderStatus = 'Submitted' | 'Processing' | 'Ready' | 'Completed' | 'Cancelled'
type Order = StorefrontRecord & {
  reference?: string; creation?: string; modified?: string; total?: number | string; currency?: string
  contact_name?: string; contact_phone?: string; fulfilment_method?: string; fulfilment_address?: string
  payment_status?: string; status?: string; flow_id?: string; flow_version?: number
  customer_answers_json?: unknown; items_json?: unknown
}
type Flow = StorefrontRecord & { flow_id?: string; flow_version?: number; fields_json?: unknown }
type OrderItem = { product_id?: string; name?: string; pack_label?: string; quantity?: number; unit_price?: number; line_total?: number }
type Answers = Record<string, unknown>
type Filter = 'all' | 'new' | 'active' | 'completed' | 'cancelled'

const PAGE_SIZE = 100
const statusLabel = (status: string) => status === 'Submitted' ? 'New' : status === 'Processing' ? 'In progress' : status || 'New'
const statusClass = (status: string) => status === 'Completed' ? 'is-completed' : status === 'Cancelled' ? 'is-cancelled' : status === 'Ready' ? 'is-ready' : status === 'Processing' ? 'is-active' : 'is-new'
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
  if (typeof value !== 'string' || !value) return 'Date unavailable'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}
const safeStatus = (value: string): OrderStatus => ['Submitted', 'Processing', 'Ready', 'Completed', 'Cancelled'].includes(value) ? value as OrderStatus : 'Submitted'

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
  const [selectedName, setSelectedName] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [savingName, setSavingName] = useState('')
  const [actionError, setActionError] = useState('')

  const refresh = useCallback(async (quiet = false) => {
    quiet ? setRefreshing(true) : setLoading(true)
    setError('')
    try {
      const [nextOrders, nextFlows] = await Promise.all([
        loadOrders(),
        engine.listRecords<Flow>('Customer Flow', [['status', '=', 'published']], 100),
      ])
      setOrders(nextOrders)
      setFlows(nextFlows)
      setSelectedName((current) => current && nextOrders.some((order) => order.name === current) ? current : '')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Orders could not be loaded. Try again.')
    } finally { setLoading(false); setRefreshing(false) }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  const counts = useMemo(() => ({
    all: orders.length,
    new: orders.filter((order) => safeStatus(String(order.status || 'Submitted')) === 'Submitted').length,
    active: orders.filter((order) => ['Processing', 'Ready'].includes(safeStatus(String(order.status || 'Submitted')))).length,
    completed: orders.filter((order) => safeStatus(String(order.status || 'Submitted')) === 'Completed').length,
    cancelled: orders.filter((order) => safeStatus(String(order.status || 'Submitted')) === 'Cancelled').length,
  }), [orders])

  const visibleOrders = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase()
    return orders.filter((order) => {
      const status = safeStatus(String(order.status || 'Submitted'))
      if (filter === 'new' && status !== 'Submitted') return false
      if (filter === 'active' && !['Processing', 'Ready'].includes(status)) return false
      if (filter === 'completed' && status !== 'Completed') return false
      if (filter === 'cancelled' && status !== 'Cancelled') return false
      if (!normalizedQuery) return true
      const items = asItems(order.items_json)
      const answers = asObject(order.customer_answers_json)
      const searchable = [order.reference, order.name, order.contact_name, order.contact_phone, ...items.map((item) => item.name), ...Object.values(answers)].join(' ').toLocaleLowerCase()
      return searchable.includes(normalizedQuery)
    })
  }, [orders, query, filter])

  const selected = orders.find((order) => order.name === selectedName)
  const selectedItems = selected ? asItems(selected.items_json) : []
  const selectedAnswers = selected ? asObject(selected.customer_answers_json) : {}
  const selectedFlow = selected ? flows.find((flow) => flow.flow_id === selected.flow_id && Number(flow.flow_version) === Number(selected.flow_version)) : undefined
  const answerLabels = new Map(asFields(selectedFlow?.fields_json).map((field) => [field.id, field.label]))

  const updateStatus = async (order: Order, nextStatus: OrderStatus) => {
    if (safeStatus(String(order.status || 'Submitted')) === nextStatus) return
    setSavingName(order.name); setActionError('')
    try {
      const updated = await engine.updateRecord<Order>('Sales Order', order.name, { status: nextStatus })
      setOrders((current) => current.map((item) => item.name === order.name ? { ...item, ...updated, status: nextStatus } : item))
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Order status could not be updated. Try again.')
    } finally { setSavingName('') }
  }

  const filterOptions: Array<{ id: Filter; label: string; count: number }> = [
    { id: 'all', label: 'All orders', count: counts.all }, { id: 'new', label: 'New', count: counts.new },
    { id: 'active', label: 'In progress', count: counts.active }, { id: 'completed', label: 'Completed', count: counts.completed },
    { id: 'cancelled', label: 'Cancelled', count: counts.cancelled },
  ]

  if (selected) {
    const status = safeStatus(String(selected.status || 'Submitted'))
    return <section className="store-orders" aria-label="Order details">
      <div className="store-orders-detail-top"><button className="store-orders-back" onClick={() => { setSelectedName(''); setActionError('') }}><ArrowLeft size={16}/> Back to orders</button><button className="store-orders-refresh" disabled={refreshing} onClick={() => void refresh(true)} aria-label="Refresh orders"><RefreshCw size={15} className={refreshing ? 'store-orders-spin' : ''}/> Refresh</button></div>
      <div className="store-orders-detail-heading"><div><p className="store-orders-kicker">ORDER DETAILS</p><h2>{selected.reference || selected.name}</h2><p>{dateLabel(selected.creation || selected.modified)}</p></div><span className={`store-order-status ${statusClass(status)}`}>{statusLabel(status)}</span></div>
      {actionError && <p className="store-orders-error" role="alert">{actionError}</p>}
      <div className="store-orders-detail-grid">
        <article className="store-orders-detail-main">
          <section className="store-orders-detail-section"><div className="store-orders-section-heading"><h3>Items</h3><span>{selectedItems.reduce((total, item) => total + (Number(item.quantity) || 0), 0)} total</span></div>
            {selectedItems.length ? <div className="store-orders-items">{selectedItems.map((item, index) => <div className="store-orders-item" key={`${item.product_id || item.name}-${index}`}><span className="store-orders-item-mark"><ShoppingBag size={16}/></span><span className="store-orders-item-name"><b>{item.name || 'Item'}</b><small>{item.pack_label || 'Standard'} · Qty {Number(item.quantity) || 0}</small></span><span className="store-orders-item-price">{money(item.line_total, selected.currency)}</span></div>)}</div> : <p className="store-orders-muted">No item details were saved for this order.</p>}
            <div className="store-orders-total"><span>Total</span><b>{money(selected.total, selected.currency)}</b></div>
          </section>
          {Object.keys(selectedAnswers).length > 0 && <section className="store-orders-detail-section"><h3>Customer answers</h3><dl className="store-orders-answers">{Object.entries(selectedAnswers).map(([key, value]) => <div key={key}><dt>{answerLabels.get(key) || key.replaceAll('_', ' ')}</dt><dd>{typeof value === 'string' || typeof value === 'number' ? String(value) : JSON.stringify(value)}</dd></div>)}</dl></section>}
        </article>
        <aside className="store-orders-detail-aside">
          <section className="store-orders-detail-section"><h3>Customer</h3><p className="store-orders-customer-name">{selected.contact_name || String(selectedAnswers.contact_name || 'Customer')}</p>{selected.contact_phone && <a className="store-orders-phone" href={`tel:${encodeURIComponent(selected.contact_phone)}`}><Phone size={14}/>{selected.contact_phone}</a>}</section>
          <section className="store-orders-detail-section"><h3>Fulfilment</h3><p>{selected.fulfilment_method || 'Not specified'}</p>{selected.fulfilment_address && <p className="store-orders-muted">{selected.fulfilment_address}</p>}</section>
          <section className="store-orders-detail-section"><h3>Payment</h3><span className="store-order-status is-new">{selected.payment_status || 'Pending'}</span><p className="store-orders-muted">Payment is recorded separately from order progress.</p></section>
          <section className="store-orders-detail-section"><label className="store-orders-status-label" htmlFor="store-order-status">Order status</label><select id="store-order-status" value={status} disabled={savingName === selected.name} onChange={(event) => void updateStatus(selected, event.target.value as OrderStatus)}><option value="Submitted">New</option><option value="Processing">In progress</option><option value="Ready">Ready</option><option value="Completed">Completed</option><option value="Cancelled">Cancelled</option></select>{savingName === selected.name && <p className="store-orders-muted">Saving status…</p>}</section>
        </aside>
      </div>
    </section>
  }

  return <section className="store-orders" aria-label="Storefront orders">
    <div className="store-orders-heading"><div><h2>Orders</h2><p>Review customer orders and keep their progress up to date.</p></div><button className="store-orders-refresh" onClick={() => void refresh(true)} disabled={loading || refreshing}><RefreshCw size={15} className={refreshing ? 'store-orders-spin' : ''}/> Refresh</button></div>
    {!loading && !error && orders.length > 0 && <>
      <div className="store-orders-filter-row" role="group" aria-label="Filter orders">{filterOptions.map((option) => <button key={option.id} type="button" aria-pressed={filter === option.id} className={filter === option.id ? 'active' : ''} onClick={() => setFilter(option.id)}>{option.label}<span>{option.count}</span></button>)}</div>
      <label className="store-orders-search"><Search size={16}/><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search orders, customers, or items" aria-label="Search orders, customers, or items"/><kbd>⌕</kbd></label>
    </>}
    {loading && <div className="store-orders-loading" role="status"><LoaderCircle size={18} className="store-orders-spin"/><span>Loading orders…</span></div>}
    {error && <div className="store-orders-empty store-orders-empty-error"><h3>Orders didn’t load</h3><p>{error}</p><button className="secondary" onClick={() => void refresh()}>Try again</button></div>}
    {!loading && !error && orders.length === 0 && <div className="store-orders-empty"><span className="store-orders-empty-icon"><ShoppingBag size={20}/></span><h3>No orders yet</h3><p>New orders from your published storefront will appear here.</p></div>}
    {!loading && !error && orders.length > 0 && visibleOrders.length === 0 && <div className="store-orders-empty store-orders-no-results"><h3>No matching orders</h3><p>Try another search or choose a different status.</p><button className="secondary" onClick={() => { setQuery(''); setFilter('all') }}>Clear filters</button></div>}
    {!loading && !error && visibleOrders.length > 0 && <div className="store-orders-table-wrap"><table className="store-orders-table"><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Placed</th><th>Details</th></tr></thead><tbody>{visibleOrders.map((order) => { const status = safeStatus(String(order.status || 'Submitted')); const items = asItems(order.items_json); const itemCount = items.reduce((total, item) => total + (Number(item.quantity) || 0), 0); return <tr key={order.name}><td><button type="button" className="store-orders-open" onClick={() => setSelectedName(order.name)}><b>{order.reference || order.name}</b><small>{order.fulfilment_method || 'Fulfilment not set'}</small></button></td><td><b>{order.contact_name || 'Customer'}</b><small>{order.contact_phone || 'No phone provided'}</small></td><td>{itemCount} item{itemCount === 1 ? '' : 's'}</td><td className="store-orders-money">{money(order.total, order.currency)}</td><td><span className={`store-order-status ${statusClass(status)}`}>{statusLabel(status)}</span></td><td className="store-orders-date">{dateLabel(order.creation || order.modified)}</td><td><ChevronRight size={16}/></td></tr> })}</tbody></table></div>}
    {!loading && !error && visibleOrders.length > 0 && <p className="store-orders-count">Showing {visibleOrders.length} of {orders.length} orders</p>}
  </section>
}
