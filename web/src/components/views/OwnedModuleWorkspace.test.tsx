// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ApplicationCatalog } from '@/generated/engine-v2'
import type { DocType } from '@/types/undakit'
import { useAuthStore } from '@/lib/auth-store'
import { fetchApplicationCatalog, navigationQueryKey } from '@/lib/api/system'
import { OwnedModuleWorkspace } from './OwnedModuleWorkspace'

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@/components/layout/Breadcrumbs', () => ({ Breadcrumbs: () => <nav /> }))
vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/site-settings')>()),
  useSiteSettings: () => ({ data: { currency: 'KES' } }),
}))
vi.mock('./published/PublishedRecords', () => ({
  PublishedRecords: ({ catalog }: { catalog: ApplicationCatalog }) => <div>records in {catalog.business_scope.kind} scope</div>,
  PublishedRecordDetail: () => null,
}))
vi.mock('@/lib/api/system', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/system')>()),
  fetchApplicationCatalog: vi.fn(),
}))

const tenant = { kind: 'tenant' as const, tenant_id: 'tenant-1' }
const entity = { kind: 'legal_entity' as const, tenant_id: 'tenant-1', legal_entity_id: 'entity-a' }
const tenantCatalog = {
  revision: 1, business_scope: tenant, allowed_entity_choices: [entity], modules: [], published_queries: [{
    owner_module_id: 'shop.core', name: 'sales', capability: 'shop.sales', allowed_fields: ['name'], page_limit: 20, presentation: { title: 'Sales' },
    input_schema: { id: 'none', version: 1 }, output_schema: { id: 'out', version: 1 },
  }], published_operations: [], published_projections: [], schemas: [], blockers: [],
} as unknown as ApplicationCatalog
const doctype = { name: 'Sale', module_owner_id: 'shop.core', module_access: 'owned' } as unknown as DocType

function renderWorkspace() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><OwnedModuleWorkspace doctype={doctype} /></QueryClientProvider>)
}

describe('owned module workspace business scope', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: { name: 'alice' } as never, isAuthenticated: true })
    vi.mocked(fetchApplicationCatalog).mockReset()
    vi.mocked(fetchApplicationCatalog).mockResolvedValue(tenantCatalog)
  })
  afterEach(() => {
    cleanup()
    localStorage.clear()
    useAuthStore.setState({ user: null, isAuthenticated: false })
  })

  it.each([
    ['no saved entity', null],
    ['a saved legal entity from before the selector was removed', entity.legal_entity_id],
  ])('uses the tenant default scope with %s', async (_label, savedEntity) => {
    if (savedEntity) localStorage.setItem(`undakit.business-scope:${navigationQueryKey()[1]}|alice`, savedEntity)
    renderWorkspace()
    expect(await screen.findByText('records in tenant scope')).toBeTruthy()
    await waitFor(() => expect(vi.mocked(fetchApplicationCatalog).mock.calls.every(([scope]) => scope === undefined || scope.kind === 'tenant')).toBe(true))
    expect(vi.mocked(fetchApplicationCatalog).mock.calls.some(([scope]) => scope?.kind === 'legal_entity')).toBe(false)
  })

  it('leaves the saved entity in storage untouched', async () => {
    const key = `undakit.business-scope:${navigationQueryKey()[1]}|alice`
    localStorage.setItem(key, entity.legal_entity_id)
    renderWorkspace()
    await screen.findByText('records in tenant scope')
    expect(localStorage.getItem(key)).toBe(entity.legal_entity_id)
  })
})
