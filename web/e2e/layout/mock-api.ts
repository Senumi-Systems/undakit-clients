import type { Page, Route } from '@playwright/test'

// Mocked Engine answers for the Insights layout guard. The data is worst case on purpose: values past
// KES 12 million, long record and report names, sparse days, and a long category list.

export interface LayoutFixture {
  /** Metrics read in the dashboard and Explore; the first one is the largest. */
  money: number
}

const USER = { name: 'owner-user', email: 'owner@layout.test', full_name: 'Wanjiru Kamau Njoroge Mwangi-Odhiambo', roles: ['owner'] }

const METRICS = [
  { name: 'sales', label: 'Sales from every till, every counter and every online order this period', type: 'sum', format: 'currency', good: 'up', verified: true },
  { name: 'refunds', label: 'Refunds', type: 'sum', format: 'currency', good: 'down', verified: true },
  { name: 'net_sales', label: 'Net sales', type: 'derived', format: 'currency', good: 'up', verified: true, parts: [{ metric: 'sales', sign: '+' }, { metric: 'refunds', sign: '-' }] },
  { name: 'receipts', label: 'Receipts', type: 'count', format: 'number', good: 'up', verified: true },
  { name: 'average_sale', label: 'Average sale', type: 'ratio', format: 'currency', good: 'up', verified: true, parts: [{ metric: 'sales', role: 'numerator' }, { metric: 'receipts', role: 'denominator' }] },
  { name: 'gross_profit', label: 'Gross profit', type: 'sum', format: 'currency', good: 'up', verified: true },
  { name: 'stock_value', label: 'Stock value at cost', type: 'sum', format: 'currency', good: 'up', verified: true },
]

const TILES = ['sales', 'net_sales', 'receipts', 'average_sale', 'gross_profit'].map((metric) => ({ metric }))

const DASHBOARDS = [
  {
    name: 'shop', label: 'Shop insights', description: 'Every till and every counter in one place', pack: 'Selling', default_range: 'today', pinned: null,
    tiles: TILES,
    charts: [
      { id: 'sales_by_day', title: 'Sales by day', kind: 'bar', metrics: ['sales'], by: 'time', drill: true },
      { id: 'sales_by_category', title: 'Sales by product category with a long title that wraps', kind: 'bar', metrics: ['sales'], by: 'category', drill: true, top: 10 },
    ],
  },
  {
    name: 'stock', label: 'Stock insights', description: 'Stock on hand and stock moves', pack: 'Stock', default_range: 'today', pinned: null,
    tiles: [{ metric: 'stock_value' }, { metric: 'receipts' }],
    charts: [{ id: 'stock_by_reason', title: 'Stock moves by reason', kind: 'bar', metrics: ['stock_value'], by: 'reason', drill: true }],
  },
]

const SAVED = [
  { id: 'r-1', name: 'Expenses by category for the whole of the last quarter with a very long name', visibility: 'shop', owner: 'peter', owner_name: 'Peter Mwangi Otieno', question: { record_type: 'expense', measure: 'total_amount', by: ['category'], grain: 'month', period: 'last_3_months' }, record_types: ['expense'], modified: '2026-11-20T10:00:00Z' },
  { id: 'r-2', name: 'My monthly costs check', visibility: 'private', owner: 'owner-user', owner_name: 'Wanjiru', question: { record_type: 'expense', measure: 'total_amount', by: [], grain: 'range', period: 'last_7_days' }, record_types: ['expense'], modified: '2026-11-19T10:00:00Z' },
]

const CATALOG = [
  {
    record_type: 'expense', label: 'Expenses', description: 'Every cost the shop paid, with the supplier, the category and the account it was paid from', time_field: 'occurred_at',
    measures: [{ key: 'total_amount', agg: 'sum', field: 'amount', label: 'Total amount', format: 'currency' }, { key: 'count', agg: 'count', label: 'Number of expenses', format: 'number' }],
    dimensions: [{ path: 'category', label: 'Category', kind: 'Link', hops: 0 }, { path: 'supplier.town', label: 'Town', kind: 'Data', hops: 1, group: 'Supplier ›' }],
  },
]

// Day, week or month buckets for a range; the sample has gaps so some buckets are empty.
function bucketsFor(request: { from: string; to: string; grain: string }): string[] {
  if (request.grain === 'range') return [request.from]
  const days: string[] = []
  const end = Date.parse(`${request.to}T00:00:00Z`)
  for (let time = Date.parse(`${request.from}T00:00:00Z`); time <= end && days.length < 400; time += 86_400_000) days.push(new Date(time).toISOString().slice(0, 10))
  if (request.grain === 'day') return days
  const step = request.grain === 'week' ? 7 : 30
  return days.filter((_, index) => index % step === 0)
}

// A decimal string or null, shaped so the chart has a high bar, a low one and a missing day.
function valueAt(base: number, index: number): string | null {
  if (index % 4 === 1) return null
  if (index % 5 === 0) return '0'
  return (base * (1 + (index % 7) / 10)).toFixed(2)
}

const BASE = [12345678.9, 38, 433.5, 3948.25, 9000]

// One figure per range for the metrics the Made of panel reads, so the figures agree: sales 1,100 less refunds 200 is net
// sales 900, and sales over 10 receipts is an average sale of 110.
const RANGE_FIGURES: Record<string, string> = { sales: '1100', refunds: '200', net_sales: '900', receipts: '10', average_sale: '110' }
function rangeFigure(grain: string, metric: string): string | undefined {
  return grain === 'range' ? RANGE_FIGURES[metric] : undefined
}

function resultFor(request: Record<string, unknown>) {
  const metrics = Array.isArray(request.measures) && request.measures.length > 0
    ? (request.measures as { key: string }[]).map((measure) => measure.key)
    : (request.metrics as string[])
  const dimensions = (request.dimensions as string[] | undefined) ?? []
  const span = { from: request.from as string, to: request.to as string, grain: request.grain as string }
  const compare = request.compare !== undefined
  const rows: unknown[] = []
  const previous: unknown[] = []
  if (dimensions.length > 0) {
    for (let index = 0; index < 12; index += 1) {
      const group = [`Category ${String(index + 1)}: a long product category name that does not fit on one line`]
      rows.push({ bucket: span.from, group, labels: group, values: metrics.map((_, position) => valueAt(BASE[position] ?? 100, index + 1)) })
      previous.push({ bucket: span.from, group, labels: group, values: metrics.map(() => '1000') })
    }
    rows.push({ bucket: span.from, group: ['__other__'], label: 'Other (7)', values: metrics.map(() => '45000') })
  } else {
    for (const [index, bucket] of bucketsFor(span).entries()) {
      rows.push({ bucket, group: [], values: metrics.map((metric, position) => rangeFigure(span.grain, metric) ?? valueAt(BASE[position] ?? 100, index + position + 2)) })
      previous.push({ bucket, group: [], values: metrics.map((metric, position) => rangeFigure(span.grain, metric) ?? valueAt((BASE[position] ?? 100) * 0.8, index + position + 2)) })
    }
  }
  const labels = Object.fromEntries(metrics.map((metric) => [metric, metric]))
  const formats = Object.fromEntries(metrics.map((metric) => [metric, 'currency']))
  return { metrics, dimensions, rows, ...(compare ? { previous } : {}), labels, formats }
}

const DRILL_PAGE = {
  doctype: 'Sales Invoice', filters: [{ field: 'occurred_at', op: '>=', value: '2026-11-01' }], list_openable: true, total: '4520000', next_cursor: '',
  rows: [
    { name: 'SI-0412', title: 'Wanjiru Kamau Njoroge Mwangi-Odhiambo, till 3 counter and online order', occurred_at: '2026-11-20T14:12:00', value: '600000' },
    { name: 'SI-0377', title: 'Boda rider', occurred_at: '2026-11-04T13:20:00', value: '45000' },
  ],
}

const ENVELOPE_META = { as_of: '2026-11-23T19:14:02+03:00', time_zone: 'Africa/Nairobi' }

// Engine answers are envelopes: { data, meta }.
function json(route: Route, status: number, body: unknown, meta?: unknown) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(meta === undefined ? { data: body } : { data: body, meta }) })
}

// Answers the Engine calls the Insights pages make. Anything else is a 404 so an unexpected call shows up in the test output.
export async function mockEngine(page: Page, unmocked: string[]) {
  // Registered after the catch-all, so it answers the drill first. A derived metric is refused; a part opens its records.
  await page.route('**/api/v1/metrics/drill', async (route) => {
    const body = route.request().postDataJSON() as { metric?: string } | null
    if (body?.metric === 'net_sales') return json(route, 422, { error: { code: 'metric.derived_not_drillable', message: 'Net sales is Sales minus Refunds; open one of them to see records.' } })
    return json(route, 200, DRILL_PAGE)
  })
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    const method = route.request().method()
    const body = route.request().postDataJSON() as Record<string, unknown> | null
    if (path === '/api/auth/me') return json(route, 200, USER)
    if (path === '/api/auth/providers') return json(route, 200, { providers: [{ name: 'password', label: 'Email & Password' }] })
    if (path === '/api/v1/system/settings') return json(route, 200, { currency: 'KES', currency_precision: 2 })
    if (path === '/api/v1/system/branding') return json(route, 200, { app_name: 'Layout shop', primary_color: '#2563eb' })
    if (path === '/api/v1/system/navigation') return json(route, 200, { modules: [], branding: { app_name: 'Layout shop', primary_color: '#2563eb' }, user: { name: USER.name, full_name: USER.full_name, email: USER.email, roles: USER.roles }, admin_capabilities: ['admin'], insights: true })
    // The module catalog the shell reads; empty, so no module is hidden and no catalog error shows.
    if (path === '/api/v2/modules/catalog') return json(route, 200, { revision: 1, business_scope: { kind: 'tenant', tenant_id: 'layout-shop' }, allowed_entity_choices: [], blockers: [], modules: [], published_operations: [], published_projections: [], published_queries: [], schemas: [] })
    if (path === '/api/v1/dashboards') return json(route, 200, DASHBOARDS)
    if (path === '/api/v1/metrics') return json(route, 200, METRICS)
    if (path === '/api/v1/explore/catalog') return json(route, 200, CATALOG)
    if (path === '/api/v1/explore/reports') return json(route, 200, SAVED)
    if (path === '/api/v1/metrics/query' && method === 'POST' && body) {
      return json(route, 200, resultFor(body), ENVELOPE_META)
    }
    unmocked.push(`${method} ${path}`)
    return json(route, 404, { error: 'not mocked' })
  })
}
