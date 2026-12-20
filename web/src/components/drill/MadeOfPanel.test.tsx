// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UndakitApiError } from '@/lib/api/client'
import { queryMetrics, type MetricPart, type MetricQueryRequest, type MetricQueryResult, type MetricSummary } from '@/lib/api/insights'
import { MadeOfPanel } from './MadeOfPanel'
import { DRILL_UNAVAILABLE } from './drill-model'

vi.mock('@/lib/api/insights', () => ({ queryMetrics: vi.fn(), drillMetric: vi.fn() }))

const labels: Record<string, string> = { net_sales: 'Net sales', sales: 'Sales', refunds: 'Refunds', average_sale: 'Average sale', receipts: 'Receipts' }
const labelOf = (metric: string) => labels[metric] ?? metric
const format = (_metric: string, value: string | null | undefined) => (value ? `KES ${Number(value).toLocaleString('en-US')}` : '—')

const netSales: MetricSummary = {
  name: 'net_sales', label: 'Net sales', type: 'derived', format: 'currency', good: 'up', verified: true,
  parts: [{ metric: 'sales', sign: '+' }, { metric: 'refunds', sign: '-' }],
}
const averageSale: MetricSummary = {
  name: 'average_sale', label: 'Average sale', type: 'ratio', format: 'currency', good: 'up', verified: true,
  parts: [{ metric: 'sales', role: 'numerator' }, { metric: 'receipts', role: 'denominator' }],
}

// The Engine answers one row: the metric's value, then each part's, in the order the request names them, with the shop's zone.
function answer(values: (string | null)[]) {
  vi.mocked(queryMetrics).mockImplementation((request: MetricQueryRequest) => Promise.resolve({ metrics: request.metrics, dimensions: [], rows: [{ bucket: request.from, group: [], values }], timeZone: 'Africa/Nairobi' } as MetricQueryResult))
}

function renderPanel(metric: MetricSummary, onOpenPart = vi.fn(), onClose = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MadeOfPanel metric={metric} labelOf={labelOf} format={format} from="2026-11-01" to="2026-11-21" rangeText="1 Nov – 21 Nov 2026" onOpenPart={onOpenPart} onClose={onClose} />
    </QueryClientProvider>,
  )
  return { onOpenPart }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('MadeOfPanel', () => {
  it('names the panel by the metric, shows its value and the formula as an equation, and each part with its sign and value', async () => {
    answer(['900', '1100', '200'])
    renderPanel(netSales)
    expect(screen.getByRole('dialog', { name: 'Made of Net sales' })).toBeTruthy()
    expect(await screen.findByText('KES 900')).toBeTruthy()
    expect(screen.getByText('Net sales = Sales \u2212 Refunds')).toBeTruthy()
    const sales = screen.getByRole('button', { name: /Sales/ })
    expect(sales.textContent).toContain('KES 1,100')
    expect(sales.textContent).toMatch(/^Sales/)
    const refunds = screen.getByRole('button', { name: /Refunds/ })
    expect(refunds.textContent).toContain('\u2212')
    expect(refunds.textContent).toContain('KES 200')
  })

  it('reads the metric and every part for the same range the tile shows', async () => {
    answer(['900', '1100', '200'])
    renderPanel(netSales)
    await screen.findByText('KES 900')
    expect(queryMetrics).toHaveBeenCalledWith({ metrics: ['net_sales', 'sales', 'refunds'], from: '2026-11-01', to: '2026-11-21', grain: 'range' }, expect.anything())
  })

  it('opens the part that is tapped, with the zone of the same answer', async () => {
    answer(['900', '1100', '200'])
    const { onOpenPart } = renderPanel(netSales)
    fireEvent.click(await screen.findByRole('button', { name: /Refunds/ }))
    const part: MetricPart = { metric: 'refunds', sign: '-' }
    expect(onOpenPart).toHaveBeenCalledWith(part, 'Africa/Nairobi')
  })

  it('shows a ratio as numerator and denominator rows, with the formula divided by', async () => {
    answer(['110', '1100', '10'])
    renderPanel(averageSale)
    expect(await screen.findByText('Average sale = Sales \u00f7 Receipts')).toBeTruthy()
    const receipts = screen.getByRole('button', { name: /Receipts/ })
    expect(receipts.textContent).toContain('\u00f7')
    expect(receipts.textContent).toContain('KES 10')
    expect(screen.getByRole('button', { name: /Sales/ }).textContent).toMatch(/^Sales/)
  })

  it('shows the fallback copy, never the Engine message, when the parts cannot load', async () => {
    vi.mocked(queryMetrics).mockRejectedValue(new UndakitApiError('pq_17 timed out on shard 3', 'metric.internal', 500))
    renderPanel(netSales)
    expect(await screen.findByText(DRILL_UNAVAILABLE)).toBeTruthy()
    expect(screen.queryByText(/pq_17/)).toBeNull()
  })
})
