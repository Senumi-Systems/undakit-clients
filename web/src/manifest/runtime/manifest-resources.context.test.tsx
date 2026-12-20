// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { PageComponent, PageManifest } from '@/manifest/schema/page'
import { tenderContext, tenderInput } from '@/lib/tender'
import { gateCatalog, gateManifest } from './session-gate.fixture'
import { manifestResourceIds, useManifestRuntimeResources, type ResourceInteraction } from './manifest-resources'

const h = vi.hoisted(() => ({ execute: vi.fn() }))
vi.mock('@/lib/api/system', () => ({ fetchApplicationCatalog: async () => (await import('./session-gate.fixture')).gateCatalog(), fetchDoctypeSchema: vi.fn() }))
vi.mock('@/lib/api/client', () => ({ api: { forBusinessScope: () => ({ executePublishedQuery: h.execute }) } }))

const interaction: ResourceInteraction = { search: '', filterField: '', filterValue: '', filterDoctype: '', page: 1, pageSize: 10 }
const component = (patch: Record<string, unknown>) => ({ id: 'c', component: 'tender_panel', version: 2, region: 'side', position: 0, props: {}, ...patch }) as unknown as PageComponent
const page = (children: PageComponent[], resources: Array<Record<string, unknown>> = [{ id: 'items' }, { id: 'session' }, { id: 'other' }]) =>
  ({ spec: { resources, layout: { children } } }) as unknown as PageManifest

describe('manifestResourceIds', () => {
  it.each([
    ['a resource named only by props.context', [component({ props: { context: { register: 'session.register', location: 'session.location' } } })], ['session']],
    ['context beside a data resource', [component({ data: 'items', props: { context: { till_session: 'session.name' } } })], ['items', 'session']],
    ['context beside resource_bindings', [component({ resource_bindings: { items: 'items' }, props: { context: { register: 'session.register' } } })], ['items', 'session']],
    ['context on a nested child', [component({ id: 'box', component: 'container', data: 'items', children: [component({ props: { context: { register: 'session.register' } } })] })], ['items', 'session']],
    ['several inputs from one resource', [component({ data: 'items', props: { context: { a: 'session.a', b: 'session.b' } } })], ['items', 'session']],
    ['a context path without a field', [component({ data: 'items', props: { context: { a: 'session' } } })], ['items', 'session']],
    ['a context resource the page does not declare', [component({ data: 'items', props: { context: { a: 'ghost.x' } } })], ['items']],
    ['non-string context values', [component({ data: 'items', props: { context: { a: 7, b: null } } })], ['items']],
    ['no context', [component({ data: 'items' })], ['items']],
  ])('includes %s', (_name, children, expected) => {
    expect([...manifestResourceIds(page(children))].sort()).toEqual(expected)
  })

  it('also fetches what a context resource depends on', () => {
    const ids = manifestResourceIds(page([component({ props: { context: { register: 'session.register' } } })], [{ id: 'session', depends_on: ['other'] }, { id: 'other' }]))
    expect([...ids].sort()).toEqual(['other', 'session'])
  })
})

describe('register tender context', () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
  )

  it('loads the session named only by the tender context and sends register, location and till_session', async () => {
    h.execute.mockImplementation(async (query: { name: string }) => ({
      data: query.name === 'my_session' ? [{ name: 'TS-0001', register: 'REGI-0001', location: 'LOCA-0001' }] : [],
      meta: { total: 1 },
    }))
    const manifest = gateManifest()
    const { result } = renderHook(() => useManifestRuntimeResources(manifest, true, interaction), { wrapper })
    await waitFor(() => expect(result.current.session.data).toMatchObject({ data: [{ name: 'TS-0001' }] }))

    const tender = manifest.spec.layout.children.find((child) => child.id === 'tender')!
    const schema = gateCatalog().schemas.find((entry) => entry.ref.id === 'record_sale.input')!.schema
    const input = tenderInput({
      schema, lineEntry: { lines_path: 'items', lookup_query: 'q', lookup_input: 'term', item_map: { item: 'name' }, quantity_field: 'quantity' },
      payment: { source_doctype: 'Sale', lines_field: 'payments', reference_field: 'reference', amount_field: 'amount', currency_field: 'currency' },
      items: [], payments: [], currency: 'KES',
      context: tenderContext(tender.props.context as Record<string, string>, result.current),
    })
    expect(input).toMatchObject({ register: 'REGI-0001', location: 'LOCA-0001', till_session: 'TS-0001' })
  })
})
