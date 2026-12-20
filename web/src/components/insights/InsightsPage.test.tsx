// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UndakitApiError } from '@/lib/api/client'
import type { DashboardDefinition, MetricQueryRequest, MetricQueryResult } from '@/lib/api/insights'
import { drillMetric, queryMetrics } from '@/lib/api/insights'
import { InsightsPage } from './InsightsPage'
import { pickOption } from '@/test/select-field'
import { useInsightsViewStore } from '@/lib/insights-view'

vi.mock('@/lib/api/insights', () => ({
  fetchMetrics: vi.fn(() => Promise.resolve([
    { name: 'sales', label: 'Sales', type: 'sum', format: 'currency', good: 'up', verified: true },
    { name: 'refunds', label: 'Refunds', type: 'sum', format: 'currency', good: 'down', verified: true },
    { name: 'net_sales', label: 'Net sales', type: 'derived', format: 'currency', good: 'up', verified: true, parts: [{ metric: 'sales', sign: '+' }, { metric: 'refunds', sign: '-' }] },
  ])),
  queryMetrics: vi.fn(),
  drillMetric: vi.fn(),
}))
vi.mock('@/components/ai/AskAssistantButton', () => ({ AskAssistantPill: () => null }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@/lib/site-settings', () => ({
  useSiteSettings: () => ({ data: { currency: 'KES', currency_precision: 0 } }),
  resolvePrecision: () => 0,
  formatCurrency: (value: unknown) => `KES ${String(value)}`,
}))

const dashboard: DashboardDefinition = {
  name: 'home',
  label: 'Home',
  default_range: 'last_7_days',
  tiles: [{ metric: 'sales' }],
  charts: [{ id: 'daily', title: 'Daily totals', kind: 'bar', metrics: ['sales'], by: 'time' }],
}

// The Engine answers one tile value and one daily bucket per request; the test sets what each answers.
function answer(value: string | null, bucketValues: (string | null)[] = []) {
  vi.mocked(queryMetrics).mockImplementation((request: MetricQueryRequest) => Promise.resolve(queryResult(request, value, bucketValues)))
}

function queryResult(request: MetricQueryRequest, value: string | null, bucketValues: (string | null)[]): MetricQueryResult {
  if (request.grain === 'range') return { metrics: request.metrics, dimensions: [], rows: [{ bucket: '2026-11-15', group: [], values: [value] }] }
  return { metrics: request.metrics, dimensions: [], rows: bucketValues.map((item, index) => ({ bucket: `2026-11-${String(15 + index)}`, group: [], values: [item] })) }
}

function renderPage(definition: DashboardDefinition = dashboard) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <InsightsPage dashboard={definition} today="2026-11-21" />
    </QueryClientProvider>,
  )
}

afterEach(() => { cleanup() })

describe('InsightsPage tiles', () => {
  it.each([
    ['a decimal string is the value in the site currency', '147842', 'KES 147842'],
    ['a null value is a dash, never zero', null, '—'],
  ])('%s', async (_, value, text) => {
    answer(value)
    renderPage()
    // A tile's button is named by its label and whole value, so the value is read from there (the code and number are separate spans).
    expect((await screen.findAllByRole('button', { name: (name) => name.includes(text) })).length).toBeGreaterThan(0)
  })
})

describe('InsightsPage made of', () => {
  // The figures agree: sales 1,100 less refunds 200 is net sales 900, and the Engine answers in the shop's zone.
  const figures: Record<string, string> = { sales: '1100', refunds: '200', net_sales: '900' }
  it('opens the parts of a derived tile over the same range, and a tapped part opens its records in the shop zone', async () => {
    vi.mocked(queryMetrics).mockImplementation((request: MetricQueryRequest) => Promise.resolve({ metrics: request.metrics, dimensions: [], timeZone: 'Africa/Nairobi', rows: [{ bucket: request.from, group: [], values: request.metrics.map((metric) => figures[metric] ?? null) }] }))
    vi.mocked(drillMetric).mockResolvedValue({ doctype: 'Refund', filters: [], list_openable: false, total: '200', rows: [{ name: 'RF-0007', title: 'Till 2 refund', occurred_at: '2026-11-20T14:12:00Z', value: '200' }] })
    renderPage({ ...dashboard, tiles: [{ metric: 'net_sales' }], charts: [] })
    fireEvent.click(await screen.findByRole('button', { name: /Net sales/ }))
    expect(await screen.findByText('Net sales = Sales \u2212 Refunds')).toBeTruthy()
    expect(screen.getByRole('dialog', { name: 'Made of Net sales' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Refunds/ }))
    expect(await screen.findByRole('dialog', { name: 'Refunds' })).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Made of Net sales' })).toBeNull()
    expect(await screen.findByText(/17:12/)).toBeTruthy()
    expect(drillMetric).toHaveBeenCalledWith(expect.objectContaining({ metric: 'refunds', from: '2026-11-15', to: '2026-11-21' }), expect.anything())
    // The tile and the panel read the same days.
    const reads = vi.mocked(queryMetrics).mock.calls.map(([request]) => request).filter((request) => request.grain === 'range')
    expect(reads.length).toBeGreaterThan(0)
    expect(reads.every((request) => request.from === '2026-11-15' && request.to === '2026-11-21')).toBe(true)
  })
})

describe('InsightsPage states', () => {
  it('shows the empty message when every bucket is zero or null', async () => {
    answer('0', [null, '0'])
    renderPage()
    expect(await screen.findByText('No daily totals to show')).toBeTruthy()
  })

  it('shows the Engine message when a range is too large', async () => {
    vi.mocked(queryMetrics).mockRejectedValue(new UndakitApiError('Choose up to one year.', 'metrics.range_too_large', 400))
    renderPage()
    expect(await screen.findByText('Choose up to one year.')).toBeTruthy()
  })
})

describe('InsightsPage range', () => {
  it('starts on the dashboard default, Today when it names none, with compare off; a day range charts the last seven days', async () => {
    answer('100', [null, '0'])
    renderPage({ ...dashboard, default_range: '' })
    await screen.findByLabelText('Range')
    expect(screen.getByRole('combobox', { name: 'Range' }).textContent).toBe('Today')
    expect(screen.getByRole('checkbox', { name: /Compare/ })).toHaveProperty('checked', false)
    expect(vi.mocked(queryMetrics).mock.calls.some(([request]) => request.grain === 'day' && request.from === '2026-11-15' && request.to === '2026-11-21')).toBe(true)
  })

  it('records the range and Compare on screen so Ask Assistant can answer about them', async () => {
    answer('100', [null, '0'])
    renderPage()
    await screen.findByLabelText('Range')
    expect(useInsightsViewStore.getState().view).toEqual({ report: 'home', range: 'last_7_days', compare: false })
    pickOption('Range', 'Last 3 months')
    expect(useInsightsViewStore.getState().view).toEqual({ report: 'home', range: 'last_3_months', compare: false })
  })

  it('shows the From and To dates when Custom is picked', async () => {
    answer('100', [null, '0'])
    renderPage()
    await screen.findByLabelText('Range')
    pickOption('Range', 'Custom')
    expect(await screen.findByText('From')).toBeTruthy()
    expect(await screen.findByText('To')).toBeTruthy()
  })
})
