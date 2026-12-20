// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApplicationCatalog, ApplicationCatalogOperation } from '@/generated/engine-v2'
import { api } from '@/lib/api/client'
import { PublishedOperationForm } from './PublishedOperationForm'

vi.mock('@/lib/api/payments', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/payments')>()),
  paymentLinesOf: () => [{ method: 'Cash', amount: 100 }],
}))

const operation = {
  operation_ref: 'pos.record_sale',
  operation: 'record_sale',
  presentation: { title: 'Record sale' },
  input_schema: { id: 'none', version: 1 },
  payment: { source_doctype: 'Sale', lines_field: 'payments', reference_field: 'reference', amount_field: 'amount', currency_field: 'currency' },
} as unknown as ApplicationCatalogOperation
const catalog = { business_scope: { id: 'scope' }, schemas: [], published_operations: [operation] } as unknown as ApplicationCatalog

afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('PublishedOperationForm payment intents', () => {
  it('sends the operation_ref with the cash intent request', async () => {
    const post = vi.spyOn(api, 'post').mockRejectedValue(new Error('stop after intent'))
    render(<PublishedOperationForm catalog={catalog} operation={operation} intentIdentity="t1" currency="KES" moduleLabel="POS" />)
    fireEvent.click(screen.getByRole('button', { name: 'Record sale' }))
    await waitFor(() => expect(post).toHaveBeenCalled())
    const [path, body] = post.mock.calls[0]
    expect(path).toBe('/api/v1/payments')
    expect(body).toMatchObject({ provider: 'cash', source_doctype: 'Sale', operation_ref: 'pos.record_sale' })
  })
})
