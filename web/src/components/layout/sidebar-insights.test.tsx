// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest'
import { UndakitApiError } from '@/lib/api/client'
import { navigationQueryKey } from '@/lib/api/system'
import type { NavigationConfig } from '@/types/api'
import { MenuDrawerPanel } from './MenuDrawer'
import { Sidebar } from './Sidebar'
import { SELL_VIEW, navigationFor } from './insights-fixtures'
import { useUIStore } from '@/lib/ui-store'

// The phone menu is a drawer; it renders only while the UI store has it open.
beforeEach(() => useUIStore.setState({ sidebarOpen: true }))

const mocks = vi.hoisted(() => ({ explore: vi.fn() }))
const EXPLORE_RECORD = { record_type: 'sale', label: 'Sale', time_field: 'date', measures: [], dimensions: [] }
vi.mock('@/lib/api/explore', async (original) => ({ ...await original<typeof import('@/lib/api/explore')>(), fetchExploreCatalog: mocks.explore }))

vi.setConfig({ testTimeout: 20_000 })
afterEach(() => { cleanup(); vi.resetAllMocks() })

async function mountSidebar(admin: string[], analytics: 'models' | 'denied', { drawer = false, over = {} }: { drawer?: boolean; over?: Partial<NavigationConfig> } = {}) {
  mocks.explore.mockImplementation(() => analytics === 'denied'
    ? Promise.reject(new UndakitApiError('forbidden', 'error', 403))
    : Promise.resolve([EXPLORE_RECORD]))
  const navigation = navigationFor(admin, over)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(navigationQueryKey(), navigation)
  client.setQueryData(['page-manifests'], [])
  const nav = drawer
    ? () => <MenuDrawerPanel modulesOverride={navigation.modules} />
    : () => <Sidebar modulesOverride={navigation.modules} />
  const router = createRouter({ routeTree: createRootRoute({ component: nav }), history: createMemoryHistory({ initialEntries: ['/'] }) })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  await screen.findByRole('link', { name: SELL_VIEW.label })
}

const insightsShown = () => !!screen.queryByRole('link', { name: 'Insights' })

describe('sidebar insights follow what the actor can use', () => {
  it('nothing is asked for while the navigation answer is still pending', async () => {
    mocks.explore.mockResolvedValue([EXPLORE_RECORD])
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(['page-manifests'], [])
    const router = createRouter({ routeTree: createRootRoute({ component: () => <Sidebar modulesOverride={[]} /> }), history: createMemoryHistory({ initialEntries: ['/'] }) })
    render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(mocks.explore).not.toHaveBeenCalled()
  })

  it('owner: Insights stays', async () => {
    await mountSidebar(['doctypes', 'analytics'], 'models')
    await waitFor(() => expect(insightsShown()).toBe(true))
  })

  it('owner: Insights is a plain row before the module pages, with no heading', async () => {
    await mountSidebar(['doctypes', 'analytics'], 'models')
    await waitFor(() => expect(insightsShown()).toBe(true))
    expect(screen.queryByRole('heading', { name: 'Insights' })).toBeNull()
    const insightsLink = screen.getByRole('link', { name: 'Insights' })
    expect(insightsLink.compareDocumentPosition(screen.getByRole('link', { name: SELL_VIEW.label })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('drawer: the insight rows sit before the module pages as in the sidebar, with no heading', async () => {
    await mountSidebar(['doctypes', 'analytics'], 'models', { drawer: true })
    await waitFor(() => expect(insightsShown()).toBe(true))
    expect(screen.queryByRole('heading', { name: 'Insights' })).toBeNull()
    const insightsLink = screen.getByRole('link', { name: 'Insights' })
    expect(insightsLink.compareDocumentPosition(screen.getByRole('link', { name: SELL_VIEW.label })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('manager without admin capabilities keeps Insights when analytics allows it', async () => {
    await mountSidebar([], 'models')
    await waitFor(() => expect(insightsShown()).toBe(true))
  })

  it('cashier: a denied analytics catalog hides Insights', async () => {
    await mountSidebar([], 'denied')
    await waitFor(() => expect(mocks.explore).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(insightsShown()).toBe(false)
    expect(screen.queryByRole('link', { name: 'Insights' })).toBeNull()
  })

  it('a role without Insights (navigation.insights false) hides it and asks for no insight data', async () => {
    await mountSidebar(['doctypes', 'analytics'], 'models', { over: { insights: false } })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(insightsShown()).toBe(false)
    expect(mocks.explore).not.toHaveBeenCalled()
  })
})
