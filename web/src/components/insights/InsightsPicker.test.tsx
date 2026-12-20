// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DashboardDefinition, MetricQueryResult } from '@/lib/api/insights'
import { queryMetrics } from '@/lib/api/insights'
import { InsightsPage } from './InsightsPage'

const navigate = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@/lib/api/insights', () => ({
  fetchMetrics: vi.fn(() => Promise.resolve([{ name: 'sales', label: 'Sales', type: 'sum', format: 'currency', good: 'up', verified: true }])),
  queryMetrics: vi.fn(() => Promise.resolve({ metrics: ['sales'], dimensions: [], rows: [{ bucket: '2026-11-21', group: [], values: ['10'] }] } as MetricQueryResult)),
  drillMetric: vi.fn(),
}))
vi.mock('@/components/ai/AskAssistantButton', () => ({ AskAssistantPill: () => null }))
vi.mock('@/lib/site-settings', () => ({
  useSiteSettings: () => ({ data: { currency: 'KES', currency_precision: 0 } }),
  resolvePrecision: () => 0,
  formatCurrency: (value: unknown) => `KES ${String(value)}`,
}))

const home: DashboardDefinition = { name: 'home', label: 'Shop insights', description: 'Sales at the till.', default_range: 'today', tiles: [{ metric: 'sales' }], charts: [] }
const stock: DashboardDefinition = { name: 'stock', label: 'Stock insights', description: 'Stock on hand.', default_range: 'today', tiles: [{ metric: 'sales' }], charts: [] }
const reports = [home, stock]

function renderPage(dashboard: DashboardDefinition = home) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <InsightsPage dashboard={dashboard} reports={reports} today="2026-11-21" />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  navigate.mockClear()
})

afterEach(() => {
  cleanup()
  vi.mocked(queryMetrics).mockClear()
})

describe('report picker trigger', () => {
  it('is one button holding the title, its sub-line and the chevron: a listbox trigger that reports whether it is open', async () => {
    renderPage()
    const trigger = await screen.findByRole('button', { name: 'Report: Shop insights' })
    expect(trigger.getAttribute('aria-haspopup')).toBe('listbox')
    expect(trigger.textContent).toContain('Shop insights')
    expect(trigger.textContent).toContain('Dashboard')
    expect(trigger.querySelectorAll('button')).toHaveLength(0)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    const dialog = screen.getByRole('dialog', { name: 'Switch report' })
    expect(dialog).toBeTruthy()
  })

  it('clicking the title text itself opens the picker', async () => {
    renderPage()
    const title = await screen.findByText('Shop insights', { selector: 'h3' })
    fireEvent.click(title)
    expect(screen.getByRole('dialog', { name: 'Switch report' })).toBeTruthy()
  })

  it('opens with the search field focused and the open report ticked', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Report: Shop insights' }))
    expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Search reports' }))
    const current = screen.getByRole('option', { name: /Shop insights/ })
    expect(current.getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('option', { name: /Stock insights/ }).getAttribute('aria-selected')).toBe('false')
  })
})

describe('report picker search', () => {
  it('filters across reports by name, ignoring case, and keeps the groups that still match', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Report: Shop insights' }))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search reports' }), { target: { value: 'STOCK' } })
    expect(screen.getByRole('option', { name: /Stock insights/ })).toBeTruthy()
    expect(screen.queryByRole('option', { name: /Shop insights/ })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Explore' })).toBeNull()
  })

  it('says no report matches and offers to build it in Explore', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Report: Shop insights' }))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search reports' }), { target: { value: 'rent' } })
    expect(screen.getByText('No report called “rent”.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Build it in Explore' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/workspace/insights/explore', search: { find: 'rent' } })
  })
})

describe('report picker keyboard and choice', () => {
  it('moves from search into the list with Down, and Escape closes it and returns focus to the title', async () => {
    renderPage()
    const trigger = await screen.findByRole('button', { name: 'Report: Shop insights' })
    fireEvent.click(trigger)
    const search = screen.getByRole('searchbox', { name: 'Search reports' })
    fireEvent.keyDown(search, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(screen.getByRole('option', { name: /Shop insights/ }))
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Switch report' })).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('picking another report navigates to it, and the range and Compare carry over', async () => {
    renderPage()
    fireEvent.change(await screen.findByRole('combobox', { name: 'Range' }), { target: { value: 'last_7_days' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /Compare/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Report: Shop insights' }))
    fireEvent.click(within(screen.getByRole('listbox', { name: 'Reports' })).getByRole('option', { name: /Stock insights/ }))
    expect(navigate).toHaveBeenCalledWith({ to: '/workspace/insights/$name', params: { name: 'stock' } })
    // The page itself keeps its range when the report changes.
    expect(screen.getByRole('combobox', { name: 'Range' })).toHaveProperty('value', 'last_7_days')
    expect(screen.getByRole('checkbox', { name: /Compare/ })).toHaveProperty('checked', true)
  })

  it('keeps the range and Compare when the page shows the other report', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const view = (dashboard: DashboardDefinition) => (
      <QueryClientProvider client={client}>
        <InsightsPage dashboard={dashboard} reports={reports} today="2026-11-21" />
      </QueryClientProvider>
    )
    const { rerender } = render(view(home))
    fireEvent.change(await screen.findByRole('combobox', { name: 'Range' }), { target: { value: 'last_30_days' } })
    rerender(view(stock))
    expect(await screen.findByRole('button', { name: 'Report: Stock insights' })).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'Range' })).toHaveProperty('value', 'last_30_days')
  })
})
