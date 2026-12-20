import { afterEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '@/lib/query-client'
import { noteConfigVersion } from '@/lib/config-version'
import type { DocTypeSchema } from '@/types/undakit'
import { fetchDoctypeSchema } from './system'
import { doctypeSchemaQuery, ensureRecordSchemas } from './doctype-schema'

vi.mock('./system', () => ({ fetchDoctypeSchema: vi.fn() }))

const schemas: Record<string, DocTypeSchema> = {
  Product: { doctype: { name: 'Product', fields: [{ fieldname: 'prices', fieldtype: 'Table', options: 'Product Price' }, { fieldname: 'barcodes', fieldtype: 'Table', options: 'Product Barcode' }] }, permissions: {} } as unknown as DocTypeSchema,
  'Product Price': { doctype: { name: 'Product Price', fields: [] }, permissions: {} } as unknown as DocTypeSchema,
  'Product Barcode': { doctype: { name: 'Product Barcode', fields: [] }, permissions: {} } as unknown as DocTypeSchema,
}
// The Engine answers by slug or name alike.
vi.mocked(fetchDoctypeSchema).mockImplementation((doctype) => Promise.resolve(schemas[doctype === 'product' ? 'Product' : doctype]))

function loadNavigation() {
  queryClient.setQueryData(['navigation', 'test'], { modules: [{ module: 'Stock', label: 'Stock', doctypes: [{ name: 'Product', resource_name: 'product', label: 'Products', is_child: false }] }] })
}

afterEach(() => {
  queryClient.clear()
  vi.mocked(fetchDoctypeSchema).mockClear()
})

describe('doctypeSchemaQuery', () => {
  it('files the slug and the name under one cache entry', async () => {
    loadNavigation()
    expect(doctypeSchemaQuery('product').queryKey).toEqual(['doctype', 'Product'])
    await queryClient.fetchQuery(doctypeSchemaQuery('product'))
    await queryClient.fetchQuery(doctypeSchemaQuery('Product'))
    expect(fetchDoctypeSchema).toHaveBeenCalledTimes(1)
    expect(fetchDoctypeSchema).toHaveBeenCalledWith('Product')
  })

  it('files a schema asked by slug under its name when the navigation is not loaded yet', async () => {
    await queryClient.fetchQuery(doctypeSchemaQuery('product'))
    expect(queryClient.getQueryData(['doctype', 'Product'])).toBe(schemas.Product)
    await queryClient.fetchQuery(doctypeSchemaQuery('Product'))
    expect(fetchDoctypeSchema).toHaveBeenCalledTimes(1)
  })

  it('keeps a schema fresh until a reply carries a newer config version', async () => {
    noteConfigVersion({ data: [], meta: { config_version: 40 } })
    await queryClient.fetchQuery(doctypeSchemaQuery('Product'))
    const state = () => queryClient.getQueryState(['doctype', 'Product'])
    noteConfigVersion({ data: [], meta: { config_version: 40 } })
    noteConfigVersion({ data: [], meta: { config_version: 39 } })
    expect(state()?.isInvalidated).toBe(false)
    noteConfigVersion({ data: [], meta: { config_version: 41 } })
    expect(state()?.isInvalidated).toBe(true)
  })
})

describe('ensureRecordSchemas (the new-record route loader)', () => {
  it('requests the schema once and its child tables side by side', async () => {
    loadNavigation()
    // Intent preload, then the click: the second run is served from the cache.
    await Promise.all([ensureRecordSchemas(queryClient, 'product'), ensureRecordSchemas(queryClient, 'product')])
    await ensureRecordSchemas(queryClient, 'Product')
    expect(vi.mocked(fetchDoctypeSchema).mock.calls.map(([doctype]) => doctype)).toEqual(['Product', 'Product Price', 'Product Barcode'])
  })
})
