import { describe, expect, it } from 'vitest'
import type { CatalogueRow } from './till-catalogue'
import type { ProductBindings } from './till-product'
import { lineStockShort, stockByItem, TILL_STOCK_FIELD, withLocationStock } from './till-stock'

// Sample words only: the stock helpers are generic over whatever fields the view binds.
const bindings: ProductBindings = { key: 'name', stock_item: 'item', stock_quantity: 'quantity', stock_location: 'location' }
const stockRows: CatalogueRow[] = [
  { name: 'S1', item: 'P1', location: 'Main shop', quantity: 5 },
  { name: 'S2', item: 'P1', location: 'Main shop', quantity: 7 },
  { name: 'S3', item: 'P1', location: 'Riverside', quantity: 100 },
  { name: 'S4', item: 'P3', location: 'Riverside', quantity: 50 },
  { name: 'S5', item: 'P5', location: 'Main shop', quantity: '3' },
  { name: 'S6', item: 'P5', location: 'Main shop', quantity: '' },
]

describe('stockByItem', () => {
  it.each([
    { name: 'sums the rows at the location per item', location: 'Main shop', want: { P1: 12, P5: 3 } },
    { name: 'counts only the other location for its items', location: 'Riverside', want: { P1: 100, P3: 50 } },
    { name: 'gives nothing for a location with no rows', location: 'Depot', want: {} },
    { name: 'gives nothing when the location is unknown', location: null, want: {} },
  ])('$name', ({ location, want }) => {
    expect(Object.fromEntries(stockByItem(stockRows, bindings, location))).toEqual(want)
  })

  it('gives nothing when the view binds no stock fields', () => {
    expect(stockByItem(stockRows, { key: 'name' }, 'Main shop').size).toBe(0)
  })
})

describe('withLocationStock', () => {
  const rows: CatalogueRow[] = [
    { name: 'P1', item_name: 'Sample A', stock: 74 },
    { name: 'P2', item_name: 'Sample B', stock: 30 },
  ]
  const onHand = (merged: CatalogueRow[]) => merged.map((row) => row[TILL_STOCK_FIELD])

  it('merges the location total by the items key, and an item with no rows there counts zero', () => {
    expect(onHand(withLocationStock(rows, stockRows, bindings, 'Main shop'))).toEqual([12, 0])
  })

  it('shows no stock (null) when the session location is missing', () => {
    expect(onHand(withLocationStock(rows, stockRows, bindings, null))).toEqual([null, null])
  })

  it('treats stock as unknown (null, not zero) when the stock rows have nothing at the location', () => {
    expect(onHand(withLocationStock(rows, stockRows, bindings, 'Depot'))).toEqual([null, null])
  })

  it('treats stock as unknown when the stock rows are empty', () => {
    expect(onHand(withLocationStock(rows, [], bindings, 'Main shop'))).toEqual([null, null])
  })

  it('treats stock as unknown when the view binds no stock location', () => {
    expect(onHand(withLocationStock(rows, stockRows, { key: 'name' }, 'Main shop'))).toEqual([null, null])
  })

  it('counts an item with no row at a tracked location as zero, not unknown', () => {
    const [, second] = withLocationStock(rows, [{ name: 'S1', item: 'P1', location: 'Main shop', quantity: 4 }], bindings, 'Main shop')
    expect(second[TILL_STOCK_FIELD]).toBe(0)
  })

  it('keeps the item row itself unchanged', () => {
    const [first] = withLocationStock(rows, stockRows, bindings, 'Main shop')
    expect(first).toEqual({ name: 'P1', item_name: 'Sample A', stock: 74, [TILL_STOCK_FIELD]: 12 })
  })
})

describe('lineStockShort', () => {
  it.each([
    { name: 'gives the count when the line asks for more', quantity: 7, stock: 6, want: 6 },
    { name: 'gives nothing when the quantity is covered', quantity: 6, stock: 6, want: null },
    { name: 'gives nothing when stock is not tracked', quantity: 9, stock: null, want: null },
    { name: 'gives nothing when the stock is blank', quantity: 9, stock: '', want: null },
  ])('$name', ({ quantity, stock, want }) => {
    expect(lineStockShort({ quantity, row: { [TILL_STOCK_FIELD]: stock } })).toBe(want)
  })

  it('gives nothing for a line with no product row', () => {
    expect(lineStockShort({ quantity: 3 })).toBeNull()
  })
})
