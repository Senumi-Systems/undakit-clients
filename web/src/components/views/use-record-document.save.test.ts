// @vitest-environment jsdom
import { createElement, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { UndakitApiError } from '@/lib/api/client'
import { VALIDATION_FALLBACK } from '@/lib/api/validation-errors'
import { makeField } from '@/lib/published-form'
import { useRecordDocument } from './use-record-document'

const api = vi.hoisted(() => ({ updateDocument: vi.fn(), fetchDocument: vi.fn(), fetchDoctypeSchema: vi.fn() }))

vi.mock('@/lib/api/resources', () => ({
  updateDocument: api.updateDocument,
  fetchDocument: api.fetchDocument,
  createDocument: vi.fn(),
  fetchList: vi.fn().mockResolvedValue({ data: [], meta: { doctype: 'Currency', total: 0 } }),
  fetchRecordHistory: vi.fn().mockResolvedValue([]),
  deleteDocument: vi.fn(),
}))
vi.mock('@/lib/api/system', () => ({ fetchDoctypeSchema: api.fetchDoctypeSchema, fetchUserDirectoryByNames: vi.fn().mockResolvedValue([]) }))
vi.mock('@/lib/site-settings', () => ({ useSiteSettings: () => ({ data: { currency: 'KES', currency_precision: 2 } }) }))
vi.mock('@/components/views/use-record-workflow', () => ({ useRecordWorkflow: () => undefined }))
vi.mock('@/lib/draft-storage', () => ({
  clearDocumentDraft: vi.fn().mockResolvedValue(undefined),
  DraftPersistenceError: class extends Error {},
  loadDocumentDraft: vi.fn().mockResolvedValue(null),
  saveDocumentDraft: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('@/components/ui/toast', () => ({ toast: { show: vi.fn() } }))

const schemas: Record<string, unknown> = {
  'Kitchen Order': { doctype: { name: 'Kitchen Order', title_field: 'dining_table', fields: [
    makeField('dining_table', 'Data', { label: 'Table' }),
    makeField('items', 'Table', { label: 'Items', options: 'Kitchen Order Line' }),
  ] }, permissions: { write: true } },
  'Kitchen Order Line': { doctype: { name: 'Kitchen Order Line', title_field: 'menu_item', fields: [makeField('menu_item', 'Data', { label: 'Menu item' })] } },
}

function wrapper({ children }: { children: ReactNode }) {
  return createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }, children)
}

describe('useRecordDocument: a refused save', () => {
  it('puts field and child-row messages on their fields and lists whole-record messages in the summary', async () => {
    api.fetchDoctypeSchema.mockImplementation((doctype: string) => Promise.resolve(schemas[doctype]))
    api.fetchDocument.mockResolvedValue({ name: 'KO-1', dining_table: 'T1', items: [{ menu_item: 'M1' }], _version: '1' })
    api.updateDocument.mockRejectedValueOnce(new UndakitApiError('validation failed', 'kernel.VALIDATION_FAILED', 400, undefined, { fields: [
      { doctype: 'Kitchen Order', field: 'dining_table', type: 'LinkValidationError', message: 'The table you picked no longer exists. Choose another one.' },
      { doctype: 'Kitchen Order Line', field: 'menu_item', type: 'LinkValidationError', message: 'The menu item you picked no longer exists.' },
      { doctype: 'Kitchen Order', type: 'ValidationError', message: 'Debits and credits must be equal.' },
    ] }))

    const { result } = renderHook(() => useRecordDocument({ doctype: 'Kitchen Order', name: 'KO-1' }), { wrapper })
    await waitFor(() => { expect(result.current.draftLoaded).toBe(true) })
    act(() => { result.current.setFormData((previous) => ({ ...previous, dining_table: 'T2' })) })
    await act(async () => { await result.current.handleSave() })

    expect(result.current.fieldErrors).toEqual({
      dining_table: 'The table you picked no longer exists. Choose another one.',
      items: 'The menu item you picked no longer exists.',
    })
    expect(result.current.error).toBe(`${VALIDATION_FALLBACK} Debits and credits must be equal.`)
    expect(result.current.saving).toBe(false)
  })

  it('shows a value already used elsewhere beside its field, not as an editing conflict', async () => {
    api.fetchDoctypeSchema.mockImplementation((doctype: string) => Promise.resolve(schemas[doctype]))
    api.fetchDocument.mockResolvedValue({ name: 'KO-1', dining_table: 'T1', items: [], _version: '1' })
    api.fetchDocument.mockClear()
    api.updateDocument.mockRejectedValueOnce(new UndakitApiError('This table is already used. Enter a different one.', 'kernel.CONFLICT', 409, undefined, { fields: [
      { doctype: 'Kitchen Order', field: 'dining_table', type: 'UniqueConstraint', message: 'This table is already used. Enter a different one.' },
    ] }))

    const { result } = renderHook(() => useRecordDocument({ doctype: 'Kitchen Order', name: 'KO-1' }), { wrapper })
    await waitFor(() => { expect(result.current.draftLoaded).toBe(true) })
    const loads = api.fetchDocument.mock.calls.length
    act(() => { result.current.setFormData((previous) => ({ ...previous, dining_table: 'T2' })) })
    await act(async () => { await result.current.handleSave() })

    expect(result.current.fieldErrors).toEqual({ dining_table: 'This table is already used. Enter a different one.' })
    expect(result.current.error).toBeNull()
    expect(api.fetchDocument.mock.calls).toHaveLength(loads)
  })
})
