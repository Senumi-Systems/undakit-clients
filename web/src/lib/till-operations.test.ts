import { describe, expect, it } from 'vitest'
import { gateCatalog, gateOperation } from '@/manifest/runtime/session-gate.fixture'
import { findTillOperations, holdBody, saleLines } from './till-operations'

const reserve = gateOperation('reserve_numbers', { till_session: { type: 'string' } })
const hold = gateOperation('hold_sale', { sale_number: { type: 'string' }, till_session: { type: 'string' }, register: { type: 'string' }, items: { type: 'array' }, held_at: { type: 'string' } })
const remove = gateOperation('delete_held_sale', { sale: { type: 'string' }, till_session: { type: 'string' } })
const held = { name: 'held_sales', owner_module_id: 'desk.core', capability: 'desk.till', allowed_fields: ['name', 'total', 'held_at', 'held_name'], page_limit: 20, route: '/q', scope_policy: 'tenant_shared', input_schema: { id: 'x', version: 1 }, output_schema: { id: 'y', version: 1 }, presentation: {} }

describe('findTillOperations', () => {
  it('finds reserve, hold, remove and the held query by the owner module and the inputs each takes', () => {
    const catalog = gateCatalog([reserve, hold, remove])
    catalog.published_queries.push(held as never)
    const found = findTillOperations(catalog, 'desk.core')
    expect(found.reserve?.operation).toBe('reserve_numbers')
    expect(found.hold?.operation).toBe('hold_sale')
    expect(found.remove?.operation).toBe('delete_held_sale')
    expect(found.heldQuery?.name).toBe('held_sales')
    expect(found.saleItems).toBeUndefined()
    expect(found.shiftSummary).toBeUndefined()
  })

  it('finds the sale lines and the shift summary queries by their fields, within the owner module', () => {
    const catalog = gateCatalog([reserve])
    const query = (name: string, allowed_fields: string[]) => ({ ...held, name, allowed_fields })
    catalog.published_queries.push(
      query('sale_items', ['name', 'item', 'quantity', 'unit_price', 'amount']) as never,
      query('x_report', ['status', 'owner', 'sale_count', 'total']) as never,
      { ...query('other_items', ['item', 'quantity', 'unit_price']), owner_module_id: 'other.core' } as never,
    )
    const found = findTillOperations(catalog, 'desk.core')
    expect(found.saleItems?.name).toBe('sale_items')
    expect(found.shiftSummary?.name).toBe('x_report')
  })

  it('leaves a kind out when several operations match it, or another module owns them', () => {
    const twice = gateCatalog([reserve, gateOperation('count_numbers', { till_session: { type: 'string' } })])
    expect(findTillOperations(twice, 'desk.core').reserve).toBeUndefined()
    expect(findTillOperations(gateCatalog([hold, remove]), 'other.core')).toEqual({})
  })
})

describe('holdBody', () => {
  it('sends only the fields the published hold_sale input takes, and the time as the schema types it', () => {
    const catalog = gateCatalog([hold])
    const operation = catalog.published_operations.find((op) => op.operation === 'hold_sale')!
    const body = holdBody(catalog, operation, {
      sale_number: 'SALE-2026-00001', till_session: 'TILL-1', register: 'R1', location: 'L1', held_name: 'x', held_by: 'y',
      items: [{ product: 'coffee', product_name: 'Coffee', rate: '120', quantity: 2, amount: 240 }], held_at: Date.UTC(2026, 10, 18, 9, 5),
    })
    expect(Object.keys(body).sort()).toEqual(['held_at', 'items', 'register', 'sale_number', 'till_session'])
    expect(body.held_at).toBe('2026-11-18T09:05:00.000Z')
  })
})

describe('saleLines', () => {
  it('names each line from the register catalogue, falling back to the item code', () => {
    const rows = [{ item: 'MS500G', quantity: 1, unit_price: '100', amount: 100 }, { item: 'UNKNOWN', quantity: 1, unit_price: '5', amount: 5 }]
    expect(saleLines(rows, { MS500G: 'Mumias sugar 500 g' }).map((line) => line.product_name)).toEqual(['Mumias sugar 500 g', 'UNKNOWN'])
  })

  it('maps sale_items rows to cart lines and drops rows with no item or no quantity', () => {
    expect(saleLines([
      { item: 'unga', quantity: 2, unit_price: '230', amount: 460 },
      { item: '', quantity: 1 },
      { item: 'bread', quantity: 0 },
    ])).toEqual([{ product: 'unga', product_name: 'unga', rate: '230', quantity: 2, amount: 460 }])
  })
})
