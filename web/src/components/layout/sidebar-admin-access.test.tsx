// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { navigationQueryKey } from '@/lib/api/system'
import { Sidebar } from './Sidebar'
import { SELL_VIEW, navigationFor } from './insights-fixtures'

const mocks = vi.hoisted(() => ({ explore: vi.fn(), manifests: vi.fn() }))
vi.mock('@/lib/api/explore', async (original) => ({ ...await original<typeof import('@/lib/api/explore')>(), fetchExploreCatalog: mocks.explore }))
vi.mock('@/lib/api/page-manifests', async (original) => ({ ...await original<typeof import('@/lib/api/page-manifests')>(), fetchPageManifests: mocks.manifests, fetchPageManifestByRoute: vi.fn().mockResolvedValue({ spec: { resources: [] } }) }))

vi.setConfig({ testTimeout: 20_000 })
afterEach(() => { cleanup(); vi.resetAllMocks() })

async function mountSidebar(admin: string[]) {
  mocks.explore.mockRejectedValue(new Error('denied'))
  mocks.manifests.mockResolvedValue([])
  const navigation = navigationFor(admin)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(navigationQueryKey(), navigation)
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Sidebar modulesOverride={navigation.modules} /> }), history: createMemoryHistory({ initialEntries: ['/'] }) })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  await screen.findByRole('link', { name: SELL_VIEW.label })
}

describe('sidebar admin entries follow the admin capability', () => {
  it('actor without admin capabilities: no Settings, no API Docs, no manifest list request', async () => {
    await mountSidebar([])
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'API Docs' })).toBeNull()
    expect(screen.queryByRole('link', { name: /workspace settings/i })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Add modules' })).toBeNull()
    expect(mocks.manifests).not.toHaveBeenCalled()
  })

  it('actor with admin capabilities: no System section; the footer holds only Add modules and the manifest list loads', async () => {
    await mountSidebar(['doctypes', 'users'])
    expect(screen.queryByText('System')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'API Docs' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Add modules' }).getAttribute('href')).toBe('/workspace/admin/marketplace')
    await waitFor(() => expect(mocks.manifests).toHaveBeenCalled())
  })
})
