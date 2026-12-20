import { describe, expect, it, vi } from 'vitest'
import type { ApplicationCatalog } from '@/generated/engine-v2'
import type { PageResource } from '@/manifest/schema/page'
import { catalogueSourceFor } from './product-finder-source'

const executePublishedQuery = vi.fn(async () => ({ data: [], as_of: '', freshness: {} }))
vi.mock('@/lib/api/client', () => ({
  api: { forBusinessScope: () => ({ executePublishedQuery }) },
}))

const scope = { kind: 'tenant', tenant_id: 'tenant-1' } as ApplicationCatalog['business_scope']
const query = { owner_module_id: 'inventory.core', name: 'item_search', page_limit: 200, route: '/api/v1/modules/inventory.core/queries/item_search' }
const catalog = { business_scope: scope, published_queries: [query] } as unknown as ApplicationCatalog

function resource(params: Record<string, unknown>, kind = 'published.query'): PageResource {
  return { id: 'items', query: kind, params } as unknown as PageResource
}

describe('catalogueSourceFor', () => {
  it.each([
    { name: 'a published query the catalogue lists', res: resource({ owner_module_id: 'inventory.core', query_name: 'item_search' }), found: true },
    { name: 'a query the catalogue does not list', res: resource({ owner_module_id: 'inventory.core', query_name: 'unknown' }), found: false },
    { name: 'a resource that is not a published query', res: resource({ doctype: 'Item' }, 'document.list'), found: false },
  ])('$name', ({ res, found }) => {
    expect(catalogueSourceFor(res, catalog, 'site-a') !== null).toBe(found)
  })

  it('keys the cache on site, scope, query and input', () => {
    const source = catalogueSourceFor(resource({ owner_module_id: 'inventory.core', query_name: 'item_search', input: { term: 'x' } }), catalog, 'site-a')
    expect(source?.key).toBe(`site-a|${JSON.stringify(scope)}|inventory.core/item_search|{"term":"x"}`)
  })

  it('pages the query with the cursor and the query page limit', async () => {
    const source = catalogueSourceFor(resource({ owner_module_id: 'inventory.core', query_name: 'item_search' }), catalog, 'site-a')
    await source?.fetchPage('cursor-2')
    expect(executePublishedQuery).toHaveBeenCalledWith(query, {}, 'cursor-2', 200)
  })
})
