// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drillMetric, type MetricDrillRequest, type MetricDrillResult } from '@/lib/api/insights'
import { useUIStore } from '@/lib/ui-store'
import { UndakitApiError } from '@/lib/api/client'
import { DrillPanel } from './DrillPanel'
import { DRILL_UNAVAILABLE, type DrillTarget } from './drill-model'

const navigate = vi.fn()
vi.mock('@/lib/api/insights', () => ({ drillMetric: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@/lib/site-settings', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return { ...actual, useSiteSettings: () => ({ data: { currency: 'KES', currency_precision: 0 } }), resolvePrecision: () => 0 }
})

const target: DrillTarget = {
  heading: 'Transport · expenses',
  rangeText: '1 Sep – 21 Nov 2026',
  request: { metric: 'spend', from: '2026-09-01', to: '2026-11-21', group: { category: 'transport' } },
  unit: 'money',
  timeZone: 'Africa/Nairobi',
}

function page(overrides: Partial<MetricDrillResult>): MetricDrillResult {
  return {
    doctype: 'Expense',
    filters: [{ field: 'category', op: '=', value: 'transport' }],
    list_openable: true,
    total: '38450',
    rows: [{ name: 'E-0412', title: 'Boda rider, stock run', occurred_at: '2026-11-20T14:12:00', value: '600' }],
    ...overrides,
  }
}

// Answers each drill request from the pages the test set: the first call has no cursor.
function answer(...pages: MetricDrillResult[]) {
  vi.mocked(drillMetric).mockImplementation((request: MetricDrillRequest) => {
    const index = request.cursor ? pages.findIndex((item) => item.next_cursor === request.cursor) + 1 : 0
    return Promise.resolve(pages[index] ?? pages[0])
  })
}

function renderPanel(onClose = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><DrillPanel target={target} onClose={onClose} /></QueryClientProvider>)
  return onClose
}

beforeEach(() => {
  navigate.mockClear()
  useUIStore.setState({ filterStates: {} })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('DrillPanel', () => {
  it('is a dialog named by its heading, with the range, the total equal to the bar, and the records', async () => {
    answer(page({}))
    renderPanel()
    expect(screen.getByRole('dialog', { name: 'Transport · expenses' })).toBeTruthy()
    expect(await screen.findByText(/1 Sep – 21 Nov 2026 · KES\s38,450 · newest first/)).toBeTruthy()
    expect(screen.getByRole('listitem').textContent).toContain('E-0412 · Boda rider, stock run')
    expect(screen.getByRole('listitem').textContent).toMatch(/KES\s600/)
  })

  it('offers the list with the filters when the Engine says it can be opened and every filter maps', async () => {
    answer(page({}))
    renderPanel()
    fireEvent.click(await screen.findByRole('button', { name: 'Open in Expense with this filter' }))
    expect(useUIStore.getState().filterStates).toEqual({ Expense: { match: 'all', rules: [{ field: 'category', kind: 'text', op: 'is', value: 'transport' }] } })
    expect(navigate).toHaveBeenCalledWith({ to: '/workspace/$doctype', params: { doctype: 'Expense' } })
  })

  it.each([
    { name: 'the list cannot show the same records', result: page({ list_openable: false }) },
    { name: 'an operator with no list rule cannot be read as one', result: page({ filters: [{ field: 'posting_date', op: '!=', value: '2026-09-01' }] }) },
  ])('hides the open button when $name', async ({ result }) => {
    answer(result)
    renderPanel()
    await screen.findByText(/newest first/)
    expect(screen.queryByRole('button', { name: /Open in/ })).toBeNull()
  })

  it('offers the list for a Date range: both bounds become list date rules', async () => {
    answer(page({ filters: [{ field: 'posting_date', op: '>=', value: '2026-09-01' }, { field: 'posting_date', op: '<=', value: '2026-11-21' }] }))
    renderPanel()
    fireEvent.click(await screen.findByRole('button', { name: 'Open in Expense with this filter' }))
    expect(useUIStore.getState().filterStates).toEqual({ Expense: { match: 'all', rules: [{ field: 'posting_date', kind: 'date', op: 'on_or_after', value: '2026-09-01' }, { field: 'posting_date', kind: 'date', op: 'on_or_before', value: '2026-11-21' }] } })
  })

  it('closes on Escape', async () => {
    answer(page({}))
    const onClose = renderPanel()
    await screen.findByText(/newest first/)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })

  it('reads the next page when the end of the list comes into view, with its cursor', async () => {
    const seen: (() => void)[] = []
    vi.stubGlobal('IntersectionObserver', class {
      constructor(private readonly callback: (entries: { isIntersecting: boolean }[]) => void) { seen.push(() => { callback([{ isIntersecting: true }]) }) }
      observe() { /* the callback is run by the test, as the browser would */ }
      disconnect() { /* nothing to release in the stub */ }
    })
    answer(page({ next_cursor: 'c1' }), page({ rows: [{ name: 'E-0377', title: 'Boda rider', occurred_at: '2026-11-04T13:20:00', value: '450' }], next_cursor: '' }))
    renderPanel()
    await screen.findByText(/E-0412/)
    await waitFor(() => { seen.forEach((visible) => { visible() }) })
    expect(await screen.findByText(/E-0377/)).toBeTruthy()
    expect(drillMetric).toHaveBeenLastCalledWith(expect.objectContaining({ cursor: 'c1' }), expect.anything())
  })

  it('shows the Engine message for a running total, with no records list', async () => {
    vi.mocked(drillMetric).mockRejectedValue(new UndakitApiError('Running balance is a running total; open its sales or refunds to see records.', 'metric.derived_not_drillable', 422))
    renderPanel()
    expect(await screen.findByText('Running balance is a running total; open its sales or refunds to see records.')).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'Records' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Open in/ })).toBeNull()
  })

  it('shows the fallback copy for any other drill error, never its raw message', async () => {
    vi.mocked(drillMetric).mockRejectedValue(new UndakitApiError('SQLSTATE 42S22: unknown column expenses.amt', 'metric.internal', 500))
    renderPanel()
    expect(await screen.findByText(DRILL_UNAVAILABLE)).toBeTruthy()
    expect(screen.queryByText(/SQLSTATE/)).toBeNull()
  })
})
