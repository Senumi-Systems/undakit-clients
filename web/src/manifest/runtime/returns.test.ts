import { describe, expect, it, vi } from 'vitest'
import { UndakitApiError } from '@/lib/api/client'
import { gateCatalog, gateManifest } from './session-gate.fixture'
import { receiptLines, returnsCatalog, reasons } from './returns.fixture'
import { lineLabel, plainQuantity, resolveNames, refundTotal, returnFailureMessage, returnInput, returnPlan, type ReturnPlan } from './returns'

const planFor = (catalog = returnsCatalog()) => returnPlan(gateManifest(), catalog)

describe('returnPlan', () => {
  it('finds the lines query, the return operation, its reason and the lookup from the catalog and the register context', () => {
    const plan = planFor() as ReturnPlan
    expect(plan.problem).toBeUndefined()
    expect(plan).toMatchObject({ lineInput: 'receipt', quantity: 'quantity', reference: 'return_of', linesField: 'items', keys: ['item', 'unit_price'], price: 'unit_price', paymentsField: 'payments', amountField: 'amount' })
    expect(plan.lines.name).toBe('receipt_lines')
    expect(plan.operation?.operation).toBe('return_items')
    expect(plan.reason).toEqual({ field: 'reason', options: reasons })
    expect(plan.lookup).toMatchObject({ query: { name: 'refund_lookup' }, receipt: 'receipt', context: ['location'] })
    expect(plan.payments).toMatchObject({ query: { name: 'sale_payments' }, input: 'sale' })
    expect(plan.names).toMatchObject({ field: 'name', source: 'item', title: 'item_name' })
    expect(plan.names?.query.name).toBe('item_search')
  })

  it('offers restock only when the published operation has the flag', () => {
    expect((planFor() as ReturnPlan).restock).toBeUndefined()
    expect((planFor(returnsCatalog(1, true)) as ReturnPlan).restock).toBe('restock')
  })

  it('never guesses: an ambiguous or missing return operation or lookup is a plain problem, no lines query means no returns', () => {
    expect(planFor(returnsCatalog(2))?.problem).toMatch(/not set up/)
    expect(planFor(returnsCatalog(0))?.problem).toMatch(/not set up/)
    expect(planFor(gateCatalog())).toBeNull()
    const noLookup = returnsCatalog()
    noLookup.published_queries = noLookup.published_queries.filter((query) => query.name !== 'refund_lookup')
    expect(planFor(noLookup)?.problem).toMatch(/not set up/)
  })

  it('picks the one-sale lookup when a list of sales has the same inputs, and still refuses two of either kind', () => {
    const withList = (lookupLimit: number) => {
      const catalog = returnsCatalog()
      const lookup = catalog.published_queries.find((query) => query.name === 'refund_lookup')!
      lookup.page_limit = lookupLimit
      catalog.published_queries.push({ ...lookup, name: 'my_sales', route: '/q/my_sales', page_limit: 20 })
      return catalog
    }
    expect((planFor(withList(1)) as ReturnPlan).lookup?.query.name).toBe('refund_lookup')
    expect(planFor(withList(20))?.problem).toMatch(/not set up/)
    const twoLookups = withList(1)
    twoLookups.published_queries.push({ ...twoLookups.published_queries.find((query) => query.name === 'refund_lookup')!, name: 'other_lookup' })
    expect(planFor(twoLookups)?.problem).toMatch(/not set up/)
  })
})

describe('refund and input', () => {
  it('computes the refund exactly', () => {
    expect(refundTotal(receiptLines, { 'BAL-1': '3', 'BAL-2': '2' }, 'unit_price')).toBe('40.28')
    expect(refundTotal(receiptLines, {}, 'unit_price')).toBe('0')
  })

  it('builds the input from the register context, the sale, the reason and the chosen lines, with one refund equal to the total', () => {
    const catalog = returnsCatalog()
    const plan = planFor(catalog) as ReturnPlan
    const row = { name: 'TILL-1', register: 'REG-2', location: 'LOC-1' }
    const args = { lines: receiptLines, picked: { 'BAL-1': '0', 'BAL-2': '2' }, receipt: 'S-0427', reason: 'Wrong item', restock: true, row, method: 'Cash', total: '39.98', currency: 'KES' }
    expect(returnInput(plan, catalog, args)).toEqual({
      register: 'REG-2', location: 'LOC-1', till_session: 'TILL-1', return_of: 'S-0427', reason: 'Wrong item',
      items: [{ item: 'IT-2', unit_price: 19.99, quantity: 2 }],
      payments: [{ method: 'Cash', amount: 39.98 }],
    })
  })

  it('sends restock only when the operation publishes it', () => {
    const catalog = returnsCatalog(1, true)
    const plan = planFor(catalog) as ReturnPlan
    const args = { lines: receiptLines, picked: { 'BAL-2': '2' }, receipt: 'S-0427', reason: 'Damaged', restock: true, row: { register: 'REG-2', location: 'LOC-1', till_session: 'TILL-1' }, method: 'Cash', total: '39.98', currency: 'KES' }
    expect(returnInput(plan, catalog, args)).toMatchObject({ restock: true, reason: 'Damaged' })
    expect(returnInput(planFor() as ReturnPlan, returnsCatalog(), args)).not.toHaveProperty('restock')
  })
})

describe('returnFailureMessage', () => {
  it.each([
    [{ type: 'CONFLICT', message: 'Line Balance remaining_quantity would fall below 0' }, 'Some of these items were already returned. Open the receipt again to see what is left.'],
    [{ type: 'CONFLICT', message: 'This till belongs to another cashier' }, 'This till belongs to another cashier. Nothing was refunded.'],
    [{ type: 'CONFLICT', message: 'Till is not open' }, 'Till is not open. Nothing was refunded.'],
    [{ type: 'CONFLICT', message: 'Only a paid receipt can be returned' }, 'Only a paid receipt can be returned. Nothing was refunded.'],
    [{ type: 'NOT_FOUND', message: 'Receipt "R-404" not found' }, 'That receipt was not found. Check the number and try again.'],
    [new UndakitApiError('forbidden', 'forbidden', 403), 'You are not allowed to make this return.'],
    [new TypeError('Failed to fetch'), 'We could not confirm the refund. Try again: it will not be refunded twice.'],
  ])('maps %o', (error, message) => expect(returnFailureMessage(error)).toBe(message))
})

describe('resolveNames', () => {
  const pages: Record<string, { rows: Array<Record<string, unknown>>; next?: string }> = {
    '': { rows: [{ name: 'IT-1', item_name: 'Foo' }], next: 'c1' },
    c1: { rows: [{ name: 'IT-9', item_name: 'Other' }], next: 'c2' },
    c2: { rows: [{ name: 'IT-2', item_name: 'Bar' }], next: 'c3' },
    c3: { rows: [{ name: 'IT-3', item_name: 'Baz' }] },
  }
  const fetchPage = vi.fn(async (cursor: string) => pages[cursor])

  it('pages the lookup until every line item is named, then stops', async () => {
    fetchPage.mockClear()
    const rows = await resolveNames(fetchPage, ['IT-1', 'IT-2'], 'name')
    expect(rows.map((row) => row.item_name)).toEqual(['Foo', 'Bar'])
    expect(fetchPage.mock.calls.map((call) => call[0])).toEqual(['', 'c1', 'c2'])
  })

  it('stops at the last page or the page cap and leaves unknown ids unnamed', async () => {
    fetchPage.mockClear()
    expect((await resolveNames(fetchPage, ['IT-404'], 'name')).length).toBe(0)
    expect(fetchPage).toHaveBeenCalledTimes(4)
    fetchPage.mockClear()
    expect((await resolveNames(fetchPage, ['IT-3'], 'name', 2)).length).toBe(0)
    expect(fetchPage).toHaveBeenCalledTimes(2)
  })
})

describe('line names and plain quantities', () => {
  // The engine sends keys alphabetically, so the barcode comes before the title.
  const found = { barcode: '6000001', item_name: 'Sugar 1kg', name: 'ITEM-0001', price: '63.000000000' }
  const line = { name: 'SL-1', item: 'ITEM-0001' }
  const plan = (title?: string) => ({ names: { query: {} as ReturnPlan['lines'], field: 'name', source: 'item', title } })

  it.each([
    ['the register title binding, not the first text field', plan('item_name'), found, 'Sugar 1kg'],
    ['the first non-identity text field when the register binds no title', plan(), { item_name: 'Sugar 1kg', name: 'ITEM-0001' }, 'Sugar 1kg'],
    ['the line key when the lookup has no such row', plan('item_name'), undefined, 'ITEM-0001'],
    ['the lookup row when the bound title is empty', plan('item_name'), { ...found, item_name: '' }, '6000001'],
  ])('labels a line with %s', (_case, withNames, row, expected) => expect(lineLabel(line, withNames, row)).toBe(expected))

  it.each([
    ['2.000000000', '2'], ['1.000000000', '1'], ['0.500000000', '0.5'], ['0.000000000', '0'], ['0', '0'], ['12.340000000', '12.34'], ['10', '10'], [undefined, '0'], ['', '0'],
  ])('shows %s as %s', (value, expected) => expect(plainQuantity(value)).toBe(expected))
})
