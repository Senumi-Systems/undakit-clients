// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { PageManifest } from '@/manifest/schema/page'
import { useManifestRuntimeResources, type ResourceInteraction } from './manifest-resources'

const h = vi.hoisted(() => ({ fetchList: vi.fn() }))
vi.mock('@/lib/api/resources', () => ({ fetchList: h.fetchList }))
vi.mock('@/lib/api/doctype-schema', () => ({
  doctypeSchemaQuery: (doctype: string) => ({ queryKey: ['schema', doctype], queryFn: async () => ({ doctype: { name: doctype, fields: [] } }) }),
}))

const supplierList = { metadata: { name: 'supplier-list' }, spec: { resources: [{ id: 'records', query: 'document.list', params: { doctype: 'Supplier' } }], layout: { children: [{ id: 'table', component: 'record_table', data: 'records' }] } } } as unknown as PageManifest
const base: ResourceInteraction = { search: '', filterField: '', filterValue: '', filterDoctype: '', page: 1, pageSize: 50 }
const rows = { data: [{ name: 'SUPP-0001' }, { name: 'SUPP-0002' }], meta: { total: 2 } }

describe('record list while a new filter or search loads', () => {
  it.each([
    ['a search', { ...base, search: 'Ouma' }],
    ['a sort', { ...base, orderBy: 'supplier_name ASC' }],
    ['another page', { ...base, page: 2 }],
  ])('%s keeps the rows already shown instead of the loading state, so the toolbar stays mounted', async (_name, next) => {
    h.fetchList.mockReset()
    h.fetchList.mockResolvedValueOnce(rows).mockReturnValue(new Promise(() => undefined))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const { result, rerender } = renderHook(({ interaction }) => useManifestRuntimeResources(supplierList, true, interaction), { wrapper, initialProps: { interaction: base } })
    await waitFor(() => expect(result.current.records.kind).toBe('normal'))

    rerender({ interaction: next })
    await waitFor(() => expect(h.fetchList).toHaveBeenCalledTimes(2))
    expect(result.current.records.kind).not.toBe('loading')
    expect(result.current.records.data).toMatchObject({ data: rows.data })
  })
})
