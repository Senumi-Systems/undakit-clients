import { describe, expect, it, vi } from 'vitest'
import type { PageManifest, PageResource } from '@/manifest/schema/page'
import { fetchDoctypeSchema } from '@/lib/api/system'
import { buildManifestListFilters, fetchManifestResource, lookupResourceIds, publishedQueryInput, resourceLookup, type ResourceInteraction } from './manifest-resources'

const catalog = vi.hoisted(() => ({ execute: vi.fn(), getEnvelope: vi.fn() }))
vi.mock('@/lib/api/system', () => ({
  fetchApplicationCatalog: async () => ({ business_scope: { kind: 'tenant' }, schemas: [], published_queries: [{ owner_module_id: 'shop.core', name: 'item_search', page_limit: 20 }] }),
  fetchDoctypeSchema: vi.fn(),
}))
vi.mock('@/lib/api/client', () => ({ api: { forBusinessScope: () => ({ executePublishedQuery: catalog.execute }), getEnvelope: catalog.getEnvelope } }))

const noInteraction: ResourceInteraction = {
  search: '', filterField: '', filterValue: '', filterDoctype: '', page: 1, pageSize: 10,
}

describe('buildManifestListFilters', () => {
  it('sends saved component filters to the server using the list API tuple contract', () => {
    expect(buildManifestListFilters([
      { field: 'warranty_end_date', op: '>=', value: '2026-10-29' },
      { field: 'warranty_end_date', op: '<=', value: '2026-11-28' },
    ], noInteraction, 'Inventory Item')).toBe(JSON.stringify([
      ['warranty_end_date', '>=', '2026-10-29'],
      ['warranty_end_date', '<=', '2026-11-28'],
    ]))
  })

  it('combines saved and interactive filters without replacing the saved view scope', () => {
    const interaction = { ...noInteraction, filterField: 'status', filterValue: 'Open', filterDoctype: 'Purchase' }
    expect(buildManifestListFilters([
      { field: 'reorder_needed', op: '=', value: true },
    ], interaction, 'Purchase')).toBe(JSON.stringify([
      ['reorder_needed', '=', true],
      ['status', '=', 'Open'],
    ]))
  })

  it('does not apply a temporary filter to a different DocType resource', () => {
    const interaction = { ...noInteraction, filterField: 'status', filterValue: 'Open', filterDoctype: 'Purchase' }
    expect(buildManifestListFilters(null, interaction, 'Inventory')).toBeUndefined()
  })

  it('accepts the supported saved-view operator names and normalizes them', () => {
    expect(buildManifestListFilters([
      { field: 'state', op: 'equals', value: 'Active' },
      { field: 'amount', op: 'gte', value: 100 },
      { field: 'category', op: 'in', value: ['Food', 'Drink'] },
    ], noInteraction, 'Product')).toBe(JSON.stringify([
      ['state', '=', 'Active'],
      ['amount', '>=', 100],
      ['category', 'in', ['Food', 'Drink']],
    ]))
  })

  it('fails closed for malformed or unsupported saved filters', () => {
    expect(() => buildManifestListFilters({ field: 'status', op: '=', value: 'Open' }, noInteraction, 'Sales')).toThrow('saved view filter is invalid')
    expect(() => buildManifestListFilters([{ field: 'status', op: 'contains', value: 'Open' }], noInteraction, 'Sales')).toThrow('unsupported filter operator')
    expect(() => buildManifestListFilters([{ field: 'status', op: 'in', value: 'Open' }], noInteraction, 'Sales')).toThrow('needs a list')
    expect(() => buildManifestListFilters([{ field: 'status', op: '=', value: undefined }], noInteraction, 'Sales')).toThrow('missing a value')
  })
})

describe('published query category filter', () => {
  const picked = { ...noInteraction, filterField: 'category', filterValue: 'PC-2' }

  it('sends the selected group as the query input the query declares', () => {
    expect(publishedQueryInput({ term: 'tea' }, ['term', 'category'], picked)).toEqual({ term: 'tea', category: 'PC-2' })
  })

  it('leaves the input alone for queries without that input, and for All', () => {
    expect(publishedQueryInput({}, ['term'], picked)).toEqual({})
    expect(publishedQueryInput({}, ['category'], noInteraction)).toEqual({})
  })

  it('defaults a missing input to an empty object', () => {
    expect(publishedQueryInput(undefined, ['category'], noInteraction)).toEqual({})
    expect(publishedQueryInput(undefined, ['category'], picked)).toEqual({ category: 'PC-2' })
  })
})

describe('lookupResourceIds', () => {
  const page = (children: Array<Record<string, unknown>>) => ({
    spec: { resources: [{ id: 'items' }, { id: 'groups' }], layout: { children } },
  }) as unknown as PageManifest

  it('treats resources reached only through resource_bindings as lookups', () => {
    const ids = lookupResourceIds(page([
      { id: 'grid', component: 'product_grid', resource_bindings: { items: 'items' } },
      { id: 'tabs', component: 'category_tabs', resource_bindings: { items: 'items', categories: 'groups' } },
    ]))
    expect([...ids]).toEqual(['groups'])
  })

  it('treats a resource named only by props.context as a lookup, so a cart search never narrows it', () => {
    const ids = lookupResourceIds(page([
      { id: 'grid', component: 'product_grid', resource_bindings: { items: 'items' } },
      { id: 'tender', component: 'tender_panel', props: { context: { register: 'groups.register' } } },
    ]))
    expect([...ids]).toEqual(['groups'])
  })
})

describe('resourceLookup', () => {
  const resource = (patch: Partial<PageResource> = {}): PageResource => ({
    id: 'items', query: 'published.query', params: { owner_module_id: 'shop.core', query_name: 'item_search', input: { term: '', category: 'Drinks' } }, ...patch,
  })

  it('runs the published query with the caller input merged over the declared input', async () => {
    catalog.execute.mockResolvedValue({ data: [{ name: 'A' }, 'junk', { name: 'B' }] })
    await expect(resourceLookup(resource())?.({ term: '6001' })).resolves.toEqual([{ name: 'A' }, { name: 'B' }])
    expect(catalog.execute).toHaveBeenCalledWith(expect.objectContaining({ name: 'item_search' }), { term: '6001', category: 'Drinks' }, undefined, 20)
  })

  it.each([
    ['no resource', undefined],
    ['a document list', resource({ query: 'document.list', params: { doctype: 'Item' } })],
    ['a published query with a non-object input', resource({ params: { owner_module_id: 'shop.core', query_name: 'item_search', input: 'term' } })],
  ])('offers no lookup for %s', (_name, value) => {
    expect(resourceLookup(value)).toBeUndefined()
  })

  it('treats a missing params.input as an empty declared input', async () => {
    catalog.execute.mockResolvedValue({ data: [{ name: 'A' }] })
    const lookup = resourceLookup(resource({ params: { owner_module_id: 'shop.core', query_name: 'item_search' } }))
    await expect(lookup?.({ term: '6001' })).resolves.toEqual([{ name: 'A' }])
    expect(catalog.execute).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'item_search' }), { term: '6001' }, undefined, 20)
  })
})

describe('record list sort', () => {
  it.each([
    ['the chosen sort goes to the list API as order_by', 'amount DESC', 'amount DESC'],
    ['no sort sends no order_by, so the list keeps its default order', '', undefined],
  ])('%s', async (_name, orderBy, sent) => {
    vi.mocked(fetchDoctypeSchema).mockResolvedValue({ doctype: { name: 'Register', fields: [] } } as never)
    catalog.getEnvelope.mockResolvedValue({ data: [], meta: { total: 0 } })
    const list = { id: 'records', query: 'document.list', params: { doctype: 'Register' } } as unknown as PageResource
    await fetchManifestResource(list, { ...noInteraction, orderBy })
    const [path, query] = catalog.getEnvelope.mock.calls.at(-1) as [string, Record<string, unknown>]
    expect(path).toBe('/api/v1/resource/Register')
    expect(query.order_by).toBe(sent)
  })
})
