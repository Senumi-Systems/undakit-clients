import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getEnvelope, get, post, put, del, fetchDoctypeSchema } = vi.hoisted(() => ({
  getEnvelope: vi.fn(),
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  del: vi.fn(),
  fetchDoctypeSchema: vi.fn(),
}))

vi.mock('./client', () => ({ api: { getEnvelope, get, post, put, delete: del } }))
vi.mock('./system', () => ({ fetchDoctypeSchema }))

import { createDocument, deleteDocument, fetchDocument, fetchList, fetchRecordHistory, updateDocument } from './resources'

describe('generic resource API owner boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getEnvelope.mockResolvedValue({ data: [], meta: { total: 0 } })
  })

  it('blocks list and detail reads for owner-controlled resources before issuing resource requests', async () => {
    fetchDoctypeSchema.mockResolvedValue({ doctype: { name: 'Invoice', module_owner_id: 'billing', module_access: 'private', module_ownership_mode: 'commands_only' } })

    await expect(fetchList('Invoice')).rejects.toThrow(/owner controlled/)
    await expect(fetchDocument('Invoice', 'INV-1')).rejects.toThrow(/owner controlled/)
    expect(getEnvelope).not.toHaveBeenCalled()
  })

  it('retains generic reads for unowned supporting resources', async () => {
    fetchDoctypeSchema.mockResolvedValue({ doctype: { name: 'Customer' } })

    await expect(fetchList('Customer')).resolves.toMatchObject({ data: [], meta: { doctype: 'Customer' } })
    expect(getEnvelope).toHaveBeenCalledTimes(1)  })
})

describe('resource updates', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchDoctypeSchema.mockResolvedValue({ doctype: { name: 'Purchase' } })
  })

  it('sends editable fields and the concurrency version without server-owned columns', async () => {
    put.mockResolvedValueOnce({ name: 'PURC-0001' })

    await updateDocument('Purchase', 'PURC-0001', {
      name: 'PURC-0001',
      doc_status: 0,
      owner: 'cloud-user-1',
      creation: '2026-10-29T00:00:00Z',
      modified: '2026-10-29T00:01:00Z',
      modified_by: 'cloud-user-1',
      items: [{ product: 'PROD-0001', qty: 5, unit_cost: 800 }],
      purchase_date: '2026-10-29',
      supplier: 'SUPP-0001',
      _version: '2026-10-29T00:01:00Z',
    })

    expect(put).toHaveBeenCalledWith(
      '/api/v1/resource/Purchase/PURC-0001',
      {
        items: [{ product: 'PROD-0001', qty: 5, unit_cost: 800 }],
        purchase_date: '2026-10-29',
        supplier: 'SUPP-0001',
        _version: '2026-10-29T00:01:00Z',
      },
    )
  })

  it('refuses generic updates to owner-controlled resources', async () => {
    fetchDoctypeSchema.mockResolvedValue({ doctype: { name: 'Invoice', module_owner_id: 'billing', module_access: 'private', module_ownership_mode: 'commands_only' } })
    await expect(updateDocument('Invoice', 'INV-1', { total: 1 })).rejects.toThrow(/owner controlled/)
    expect(put).not.toHaveBeenCalled()
  })
})

describe('module-owned records on the generic record API', () => {
  const owned = [
    { name: 'Journal Entry', module_owner_id: 'accounting', module_access: 'published', module_ownership_mode: 'commands_only' },
    { name: 'Invoice', module_owner_id: 'billing', module_access: 'private', module_ownership_mode: 'crud' },
  ]

  beforeEach(() => vi.clearAllMocks())

  it.each(owned)('never issues a generic request for $name', async (doctype) => {
    fetchDoctypeSchema.mockResolvedValue({ doctype })
    await expect(createDocument(doctype.name, { memo: 'x' })).rejects.toThrow(/owner controlled/)
    await expect(updateDocument(doctype.name, 'JE-1', { memo: 'x' })).rejects.toThrow(/owner controlled/)
    await expect(deleteDocument(doctype.name, 'JE-1')).rejects.toThrow(/owner controlled/)
    await expect(fetchRecordHistory(doctype.name, 'JE-1')).rejects.toThrow(/owner controlled/)
    expect(getEnvelope).not.toHaveBeenCalled()
    expect(get).not.toHaveBeenCalled()
    expect(post).not.toHaveBeenCalled()
    expect(put).not.toHaveBeenCalled()
    expect(del).not.toHaveBeenCalled()
  })
})

describe('writes mark cached records stale', () => {
  it('reports a created record', async () => {
    const { onRecordsWritten } = await import('../record-writes')
    const { api } = await import('./client')
    const listener = vi.fn()
    onRecordsWritten(listener)
    fetchDoctypeSchema.mockResolvedValue({ doctype: { name: 'Stock Adjustment' } })
    vi.mocked(api.post).mockResolvedValueOnce({ name: 'X-1' })
    await createDocument('Stock Adjustment', { product: 'P' })
    expect(listener).toHaveBeenCalledTimes(1)
    onRecordsWritten(null)
  })
})
