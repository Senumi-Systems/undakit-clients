import { describe, expect, it } from 'vitest'
import type { ApplicationCatalogQuery, QueryResult } from '@/generated/engine-v2'
import { CATALOGUE_MAX_ITEMS, catalogueKey, catalogueStore, indexedDbStore, loadCatalogue, syncCatalogue, type CatalogueRow, type CatalogueSnapshot, type CatalogueSource, type CatalogueStore } from './till-catalogue'

interface FakePage { rows: CatalogueRow[]; next?: string }

/** Pages are served by index; the cursor of page i is `p<i>`. */
function pagedSource(pages: FakePage[], requested: Array<string | undefined> = []): CatalogueSource {
  return {
    key: 'site|scope|query|{}',
    fetchPage: async (cursor) => {
      requested.push(cursor)
      const index = cursor ? Number(cursor.slice(1)) : 0
      const page = pages[index]
      if (!page) throw new Error(`no page ${index}`)
      return { data: page.rows, next_cursor: page.next } as unknown as QueryResult
    },
  }
}

function memoryCatalogueStore(): CatalogueStore & { data: Map<string, CatalogueSnapshot> } {
  const data = new Map<string, CatalogueSnapshot>()
  return {
    data,
    get: async (key) => data.get(key),
    put: async (key, snapshot) => { data.set(key, snapshot) },
  }
}

const row = (name: string): CatalogueRow => ({ name, item_name: name })

describe('loadCatalogue', () => {
  it.each([
    { name: 'one page without cursor', pages: [{ rows: [row('a'), row('b')] }], items: ['a', 'b'], calls: 1 },
    { name: 'follows every cursor', pages: [{ rows: [row('a')], next: 'p1' }, { rows: [row('b')], next: 'p2' }, { rows: [row('c')] }], items: ['a', 'b', 'c'], calls: 3 },
    { name: 'empty catalogue', pages: [{ rows: [] }], items: [], calls: 1 },
    { name: 'stops on a page with no rows even with a cursor', pages: [{ rows: [row('a')], next: 'p1' }, { rows: [], next: 'p2' }, { rows: [row('z')] }], items: ['a'], calls: 2 },
    { name: 'stops when a cursor repeats', pages: [{ rows: [row('a')], next: 'p0' }], items: ['a', 'a'], calls: 2 },
  ])('$name', async ({ pages, items, calls }) => {
    const requested: Array<string | undefined> = []
    const snapshot = await loadCatalogue(pagedSource(pages, requested), () => 1000)
    expect(snapshot.items.map((item) => item.name)).toEqual(items)
    expect(snapshot.updatedAt).toBe(1000)
    expect(requested).toHaveLength(calls)
  })

  it('caps the copy at the device limit', async () => {
    const many = Array.from({ length: CATALOGUE_MAX_ITEMS + 10 }, (_, i) => row(`item-${i}`))
    const snapshot = await loadCatalogue(pagedSource([{ rows: many.slice(0, 3000), next: 'p1' }, { rows: many.slice(3000), next: 'p2' }]))
    expect(snapshot.items).toHaveLength(CATALOGUE_MAX_ITEMS)
  })

  it('propagates a failed page instead of returning a partial copy', async () => {
    const failing: CatalogueSource = { key: 'k', fetchPage: async () => { throw new Error('offline') } }
    await expect(loadCatalogue(failing)).rejects.toThrow('offline')
  })
})

describe('syncCatalogue', () => {
  it('stores a complete load under the source key', async () => {
    const store = memoryCatalogueStore()
    const snapshot = await syncCatalogue(pagedSource([{ rows: [row('a')], next: 'p1' }, { rows: [row('b')] }]), store, () => 5)
    expect(snapshot).toEqual({ items: [row('a'), row('b')], updatedAt: 5 })
    expect(store.data.get('site|scope|query|{}')).toEqual(snapshot)
  })

  it('leaves the stored copy untouched when a load fails', async () => {
    const store = memoryCatalogueStore()
    const previous: CatalogueSnapshot = { items: [row('old')], updatedAt: 1 }
    store.data.set('k', previous)
    const failing: CatalogueSource = { key: 'k', fetchPage: async () => { throw new Error('timeout') } }
    await expect(syncCatalogue(failing, store)).rejects.toThrow('timeout')
    expect(store.data.get('k')).toBe(previous)
  })
})

describe('catalogueStore', () => {
  const snapshot: CatalogueSnapshot = { items: [row('a')], updatedAt: 7 }

  it.each([
    { name: 'primary works', failing: false },
    { name: 'primary throws on every call', failing: true },
  ])('round-trips a copy when $name', async ({ failing }) => {
    const broken: CatalogueStore = { get: async () => { throw new Error('quota') }, put: async () => { throw new Error('quota') } }
    const store = catalogueStore(failing ? broken : memoryCatalogueStore())
    await store.put('k', snapshot)
    expect(await store.get('k')).toEqual(snapshot)
  })

  it('returns nothing when there is no primary store and no write yet', async () => {
    expect(await catalogueStore(undefined).get('k')).toBeUndefined()
  })
})

describe('indexedDbStore', () => {
  it('is unavailable when the browser has no IndexedDB', () => {
    expect(indexedDbStore(undefined)).toBeUndefined()
  })
})

describe('catalogueKey', () => {
  const query = { owner_module_id: 'inventory', name: 'item_search' } as ApplicationCatalogQuery
  const scope = { tenant_id: 't1', kind: 'tenant' as const }

  it.each([
    { name: 'same parts give the same key', other: {}, same: true },
    { name: 'another site is another copy', other: { site: '/s/b' }, same: false },
    { name: 'another input is another copy', other: { input: { term: 'x' } }, same: false },
  ])('$name', ({ other, same }) => {
    const base = { site: '/s/a', scope, query, input: { term: '' } }
    expect(catalogueKey({ ...base, ...other }) === catalogueKey(base)).toBe(same)
  })
})
