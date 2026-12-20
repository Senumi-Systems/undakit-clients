// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApplicationCatalog, ApplicationCatalogQuery } from '@/generated/engine-v2'
import { api } from '@/lib/api/client'
import { PublishedRecordDetail } from './PublishedRecords'

const query = (name: string, inputSchema: string, fields: string[]) => ({
  owner_module_id: 'pos.core', name, capability: `pos.${name}`, allowed_fields: fields, page_limit: 20, presentation: {},
  input_schema: { id: inputSchema, version: 1 }, output_schema: { id: `${name}.out`, version: 1 },
}) as unknown as ApplicationCatalogQuery
const catalog = {
  business_scope: { kind: 'tenant', tenant_id: 't' }, revision: 1,
  schemas: [
    { ref: { id: 'needs_shift', version: 1 }, schema: { properties: { shift: { type: 'string' } }, required: ['shift'] } },
    { ref: { id: 'no_input', version: 1 }, schema: { properties: {} } },
    { ref: { id: 'by_sale', version: 1 }, schema: { properties: { sale: { type: 'string' } }, required: ['sale'] } },
    { ref: { id: 'by_name', version: 1 }, schema: { properties: { register: { type: 'string' }, name: { type: 'string' } } } },
  ],
} as unknown as ApplicationCatalog
const closedSession = query('closed_session', 'needs_shift', ['name', 'shift'])
const recentSales = query('recent_sales', 'no_input', ['name', 'register', 'total', 'status'])
const mySales = query('my_sales', 'by_name', ['name', 'register', 'total', 'status', 'owner'])
const saleItems = query('sale_items', 'by_sale', ['name', 'item', 'quantity', 'unit_price', 'amount'])
const salePayments = query('sale_payments', 'by_sale', ['name', 'method', 'amount', 'reference'])
const saleLines = query('sale_lines', 'by_sale', ['name', 'item', 'unit_price', 'sold_quantity', 'remaining_quantity'])

function show(queries: ApplicationCatalogQuery[], recordKey = 'SALE-2026-00003') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><PublishedRecordDetail catalog={catalog} queries={queries} recordKey={recordKey} currency="KES" recordType="Sale" /></QueryClientProvider>)
}
const executePublishedQuery = vi.fn()
function stubQueries(rows: Record<string, unknown[]>) {
  executePublishedQuery.mockReset()
  executePublishedQuery.mockImplementation(async (entry: ApplicationCatalogQuery, input: Record<string, unknown>) => {
    const all = rows[entry.name] ?? []
    // A list asked for one record by name returns only that record, as the Engine does.
    return { data: typeof input.name === 'string' ? all.filter((row) => (row as { name?: string }).name === input.name) : all }
  })
  vi.spyOn(api, 'forBusinessScope').mockReturnValue({ executePublishedQuery } as unknown as ReturnType<typeof api.forBusinessScope>)
}

afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('published record detail', () => {
  it('reads the record from the list named after its type, not the first published query', async () => {
    stubQueries({ recent_sales: [{ name: 'SALE-2026-00003', register: 'REGI-0001', total: 128, status: 'Paid' }] })
    show([closedSession, recentSales])
    expect(await screen.findByText('REGI-0001')).toBeTruthy()
    expect(screen.getByText('Paid')).toBeTruthy()
    expect(screen.queryByText(/not in the records/)).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(executePublishedQuery.mock.calls.map(([entry]) => (entry as ApplicationCatalogQuery).name)).toEqual(['recent_sales'])
  })

  it('does not run a list that needs an input nobody gave, and says so plainly instead of failing', async () => {
    stubQueries({})
    show([closedSession])
    expect(await screen.findByText(/SALE-2026-00003 is not in the records this module shares with you/)).toBeTruthy()
    await waitFor(() => expect(executePublishedQuery).not.toHaveBeenCalled())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('still says the record is not shared when the list does not carry it', async () => {
    stubQueries({ recent_sales: [{ name: 'SALE-2026-00001', register: 'R', total: 1, status: 'Paid' }] })
    show([closedSession, recentSales])
    expect(await screen.findByText(/is not in the records this module shares with you/)).toBeTruthy()
  })

  describe('related rows of the record', () => {
    const sale = { name: 'SALE-2026-00003', register: 'REGI-0001', total: 128, status: 'Paid', owner: 'ann' }
    const rows = {
      recent_sales: [sale], my_sales: [sale],
      sale_items: [{ name: 'I1', item: 'ITM-9', quantity: '2', unit_price: '64.00', amount: '128.00' }],
      sale_payments: [{ name: 'P1', method: 'Mobile Money', amount: '128.00', reference: 'ref-777' }],
      sale_lines: [{ name: 'B1', item: 'ITM-9', unit_price: '64.00', sold_quantity: '2', remaining_quantity: '1' }],
    }
    const called = () => executePublishedQuery.mock.calls.map(([entry, input]) => `${(entry as ApplicationCatalogQuery).name}:${JSON.stringify(input)}`)

    it('shows the items and payments next to the header for a viewer who holds those reads', async () => {
      stubQueries(rows)
      show([closedSession, recentSales, saleItems, salePayments])
      expect(await screen.findByText('REGI-0001')).toBeTruthy()
      expect(await screen.findByRole('region', { name: 'Sale items' })).toBeTruthy()
      expect(await screen.findByText('ITM-9')).toBeTruthy()
      expect(await screen.findByText('Mobile Money')).toBeTruthy()
      expect(screen.getByText('ref-777')).toBeTruthy()
      expect(called()).toEqual(expect.arrayContaining([
        'recent_sales:{}', 'sale_items:{"sale":"SALE-2026-00003"}', 'sale_payments:{"sale":"SALE-2026-00003"}',
      ]))
      expect(called().some((entry) => entry.startsWith('closed_session'))).toBe(false)
    })

    it('a Cashier sees their own sale from the owner-scoped list with its item lines and no payments', async () => {
      stubQueries(rows)
      show([mySales, saleLines])
      expect(await screen.findByText('REGI-0001')).toBeTruthy()
      expect(screen.queryByText(/not in the records this module shares/)).toBeNull()
      expect(await screen.findByRole('region', { name: 'Sale lines' })).toBeTruthy()
      expect(await screen.findByText('ITM-9')).toBeTruthy()
      expect(screen.queryByRole('region', { name: /payments/i })).toBeNull()
      expect(screen.queryByText('Mobile Money')).toBeNull()
      expect(called()).toEqual(['my_sales:{"name":"SALE-2026-00003"}', 'sale_lines:{"sale":"SALE-2026-00003"}'])
    })

    it('reaches a sale beyond the first page of the list because the list is asked for it by name', async () => {
      const older = { ...sale, name: 'SALE-2026-00001', register: 'REGI-OLD' }
      stubQueries({ ...rows, my_sales: [...Array.from({ length: 20 }, (_, i) => ({ ...sale, name: `SALE-X-${i}` })), older] })
      show([mySales], 'SALE-2026-00001')
      expect(await screen.findByText('REGI-OLD')).toBeTruthy()
    })

    it('says the sale is not shared, and reads no related rows, when the list does not carry it', async () => {
      stubQueries(rows)
      show([mySales, saleLines], 'SALE-2026-00099')
      expect(await screen.findByText(/SALE-2026-00099 is not in the records this module shares with you/)).toBeTruthy()
      expect(called()).toEqual(['my_sales:{"name":"SALE-2026-00099"}'])
    })

    it('names a related read that fails without hiding the header', async () => {
      stubQueries(rows)
      executePublishedQuery.mockImplementation(async (entry: ApplicationCatalogQuery) => {
        if (entry.name === 'sale_payments') throw new Error('boom')
        return { data: rows[entry.name as keyof typeof rows] ?? [] }
      })
      show([recentSales, salePayments])
      expect(await screen.findByText('REGI-0001')).toBeTruthy()
      expect(await screen.findByText(/Sale payments could not be loaded/)).toBeTruthy()
    })
  })
})
