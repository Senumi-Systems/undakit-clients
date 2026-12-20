import { describe, expect, it } from 'vitest'
import { UndakitApiError } from '@/lib/api/client'
import { literalList, manualPaymentLabel, manualPaymentSupported, pendingSaleInput, quickCashAmounts, tenderContext, tenderFailureMessage, tenderInput, tenderMethods, tenderTotals, shortfall, usableAccounts } from './tender'

const schema = {
  type: 'object',
  properties: {
    currency: { type: 'string' }, register: { type: 'string' }, location: {}, till_session: { type: 'string' },
    items: { type: 'array', items: { type: 'object', properties: { item: { type: 'string' }, quantity: { type: 'number' }, unit_price: { type: 'number' } } } },
    payments: { type: 'array', items: { type: 'object', properties: { method: { type: 'string', enum: ['Cash', 'Card', 'Mobile Money'] }, amount: { type: 'number' }, currency: { type: 'string' }, reference: { type: 'string' } } } },
  },
}
const payment = { source_doctype: 'Sale', lines_field: 'payments', reference_field: 'reference', amount_field: 'amount', currency_field: 'currency' }
const lineEntry = { lines_path: 'items', lookup_query: 'q', lookup_input: 'term', item_map: { item: 'name', unit_price: 'price' }, quantity_field: 'quantity' }

describe('tender view bindings', () => {
  it('parses literal comma lists', () => {
    expect(literalList('literal:50, 100,200')).toEqual(['50', '100', '200'])
    expect(literalList(undefined)).toEqual([])
  })

  it('offers only the view methods the operation accepts, defaulting to the first accepted one', () => {
    expect(tenderMethods('literal:Cash,Cheque', schema, payment)).toEqual(['Cash'])
    expect(tenderMethods(undefined, schema, payment)).toEqual(['Cash'])
    expect(tenderMethods('literal:Cash,Card', { type: 'object', properties: {} }, payment)).toEqual(['Cash', 'Card'])
  })

  it('reads context values from the first row of the named resource', () => {
    const resources = { session: { data: { data: [{ name: 'TS-1', register: 'R1', location: 'Main' }] } } }
    expect(tenderContext({ register: 'session.register', till_session: 'session.name', missing: 'other.x' }, resources)).toEqual({ register: 'R1', till_session: 'TS-1' })
  })
})

describe('tender amounts', () => {
  it('offers the next configured notes above the amount due', () => {
    expect(quickCashAmounts('1730', ['50', '100', '200', '500', '1000'])).toEqual(['1750', '1800', '2000'])
    expect(quickCashAmounts('200', ['50', '100', '200', '500', '1000'])).toEqual(['500', '1000'])
    expect(quickCashAmounts('0.3', ['1'])).toEqual(['1'])
  })

  it.each([
    ['985', ['1000', '2000']],
    ['525', ['1000', '2000']],
  ])('offers the board quick amounts for %s with notes 500, 1,000, 2,000', (due, amounts) => {
    expect(quickCashAmounts(due, ['500', '1000', '2000'])).toEqual(amounts)
  })

  it('applies at most the amount due and shows the rest as change', () => {
    expect(tenderTotals('1730', [], '2000')).toEqual({ paid: '0', due: '1730', applied: '1730', change: '270', covered: true })
    expect(tenderTotals('0.3', [{ method: 'Cash', amount: '0.1' }], '0.2')).toEqual({ paid: '0.1', due: '0.2', applied: '0.2', change: '0', covered: true })
  })

  it('leaves a balance due for a partial payment', () => {
    expect(tenderTotals('100', [{ method: 'Card', amount: '60' }], '10')).toEqual({ paid: '60', due: '40', applied: '10', change: '0', covered: false })
    expect(tenderTotals('100', [], null).covered).toBe(false)
  })
})

describe('tender operation input', () => {
  it('builds a pending Sale input without payment lines', () => {
    const items = [{ name: 'ITEM-1', quantity: 2, rate: '865', row: { name: 'ITEM-1', price: '865' } }]
    expect(pendingSaleInput({ schema, lineEntry, items, context: { register: 'R1', till_session: 'TS-1' }, currency: 'KES' })).toEqual({
      items: [{ item: 'ITEM-1', unit_price: 865, quantity: 2 }],
      currency: 'KES', register: 'R1', till_session: 'TS-1',
    })
  })

  it('maps cart lines, applied payment amounts and context into the operation input', () => {
    const items = [{ name: 'ITEM-1', quantity: 2, rate: '865', row: { name: 'ITEM-1', price: '865' } }]
    const input = tenderInput({ schema, lineEntry, payment, items, payments: [{ method: 'Cash', amount: '1730' }], context: { register: 'R1', till_session: 'TS-1' }, currency: 'KES' })
    expect(input).toEqual({
      items: [{ item: 'ITEM-1', unit_price: 865, quantity: 2 }],
      payments: [{ method: 'Cash', amount: 1730, currency: 'KES' }],
      currency: 'KES', register: 'R1', till_session: 'TS-1',
    })
  })

  it('passes the open sale number as sale_number only when the published schema takes it', () => {
    const items = [{ name: 'ITEM-1', quantity: 1, rate: '865', row: { name: 'ITEM-1', price: '865' } }]
    const args = { lineEntry, payment, items, payments: [{ method: 'Cash', amount: '865' }], context: {}, currency: 'KES', saleNumber: 'SALE-2026-00007' }
    const takes = { ...schema, properties: { ...schema.properties, sale_number: { type: 'string' } } }
    expect(tenderInput({ ...args, schema: takes }).sale_number).toBe('SALE-2026-00007')
    expect(tenderInput({ ...args, schema }).sale_number).toBeUndefined()
    expect(tenderInput({ ...args, schema: takes, saleNumber: undefined }).sale_number).toBeUndefined()
  })

  it('refuses payments that do not add up to the total', () => {
    const items = [{ name: 'A', quantity: 1, rate: '10', row: { name: 'A', price: '10' } }]
    expect(() => tenderInput({ schema, lineEntry, payment, items, payments: [{ method: 'Cash', amount: '9' }], context: {}, currency: 'KES' })).toThrow(/add up/)
  })
})

describe('tender failures', () => {
  it('maps Engine errors to plain words', () => {
    expect(tenderFailureMessage(new UndakitApiError('forbidden', 'auth.forbidden', 403))).toMatch(/permission/)
    expect(tenderFailureMessage(new UndakitApiError('Till is not open', 'conflict', 409))).toMatch(/^Till is not open.*cart is kept/)
    expect(tenderFailureMessage(new UndakitApiError('Payments must add up to the sale total', 'VALIDATION_FAILED', 422))).toMatch(/^Payments must add up/)
    expect(tenderFailureMessage(new UndakitApiError('', 'bad_request', 400))).toMatch(/Check the cart/)
    expect(tenderFailureMessage(new TypeError('Failed to fetch'))).toMatch(/not confirmed/)
  })
})

const manualSchema = JSON.parse(JSON.stringify(schema))
Object.assign(manualSchema.properties.payments.items.properties, { payment_account: { type: 'string' }, verification: { type: 'string', enum: ['provider_confirmed', 'manually_recorded'] } })

describe('manual mobile money', () => {
  it.each([
    ['the line publishes payment_account and verification', manualSchema, true],
    ['the line publishes neither', schema, false],
    ['no schema at all', undefined, false],
  ])('is supported only when %s', (_name, input, expected) => {
    expect(manualPaymentSupported(input, payment)).toBe(expected)
  })

  it.each([
    [{ account_type: 'Till', number: '123456' }, 'Pay to Till 123456'],
    [{ account_type: 'Paybill', number: '247247', account_reference: 'SHOP-01' }, 'Pay to Paybill 247247, account SHOP-01'],
    [{ account_type: 'Bank', number: '0112', account_reference: '' }, 'Pay to Bank 0112'],
  ])('labels %j as %s', (account, label) => {
    expect(manualPaymentLabel(account)).toBe(label)
  })

  it.each([
    ['keeps enabled accounts only', [{ name: 'A', enabled: 1 }, { name: 'B', enabled: 0 }, { name: 'C', enabled: true }], '', ['A', 'C']],
    ['keeps accounts for every register and for this one', [{ name: 'A', enabled: 1, register: '' }, { name: 'B', enabled: 1, register: 'R1' }, { name: 'C', enabled: 1, register: 'R2' }], 'R1', ['A', 'B']],
    ['ignores the register when the session has none', [{ name: 'A', enabled: 1, register: 'R2' }], '', ['A']],
  ])('%s', (_name, rows, register, names) => {
    expect(usableAccounts(rows, register).map((row) => row.name)).toEqual(names)
  })

  it('writes the account and manual verification on the line and carries the code outside the schema', () => {
    const input = tenderInput({
      schema: manualSchema, lineEntry, payment, context: {}, currency: 'KES',
      items: [{ name: 'I', product: 'I', quantity: 2, rate: '50', amount: 100, row: { name: 'I', price: '50' } }],
      payments: [{ method: 'Cash', amount: '40' }, { method: 'Mobile Money', amount: '60', account: 'PA-1', code: 'QWE123' }],
    })
    expect(input.payments).toEqual([
      { method: 'Cash', amount: 40, currency: 'KES' },
      { method: 'Mobile Money', amount: 60, currency: 'KES', payment_account: 'PA-1', verification: 'manually_recorded', confirmation_code: 'QWE123' },
    ])
  })
})

describe('cash shortfall', () => {
  it.each([
    ['800 of 985', '985', '800', '185'],
    ['exact', '985', '985', '0'],
  ])('%s', (_name, due, tendered, expected) => {
    expect(shortfall(due, tendered)).toBe(expected)
  })
})
