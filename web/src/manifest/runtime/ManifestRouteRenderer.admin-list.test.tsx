// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { navigationQueryKey } from '@/lib/api/system'
import { navigationFor } from '@/components/layout/insights-fixtures'
import { ManifestRouteRenderer } from './ManifestRouteRenderer'

const mocks = vi.hoisted(() => ({ list: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({ useSearch: () => ({}), useNavigate: () => vi.fn() }))
vi.mock('@/lib/api/page-manifests', () => ({ fetchPageManifests: mocks.list, executeViewAction: vi.fn() }))
vi.mock('@/lib/page-runtime', () => ({ usePageManifest: () => ({ data: undefined, isLoading: true, isError: false }) }))
vi.mock('../../lib/page-runtime', () => ({ usePageManifest: () => ({ data: undefined, isLoading: true, isError: false }) }))

afterEach(() => { cleanup(); vi.resetAllMocks() })

function mount(admin: string[]) {
  mocks.list.mockResolvedValue([])
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(navigationQueryKey(), navigationFor(admin))
  render(<QueryClientProvider client={client}><ManifestRouteRenderer route="/sell" /></QueryClientProvider>)
}

describe('ManifestRouteRenderer screen list', () => {
  it.each([
    ['an actor without admin capabilities never requests the admin-only list', [] as string[], false],
    ['an administrator still loads it', ['doctypes'], true],
  ])('%s', async (_name, admin, requested) => {
    mount(admin)
    await new Promise((resolve) => setTimeout(resolve, 30))
    if (requested) await waitFor(() => expect(mocks.list).toHaveBeenCalled())
    else expect(mocks.list).not.toHaveBeenCalled()
  })
})
