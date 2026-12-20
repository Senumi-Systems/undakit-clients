import { describe, expect, it } from 'vitest'
import {
  bestSellersFirst, categoryGroups, categoryLabels, favouritePosition, favouriteProducts, LOW_STOCK, nameWithoutSize, productFromRow, rankPositions, recentProducts, soldAgo, titleParts,
} from './till-product'
import type { CatalogueRow } from './till-catalogue'

const bindings = { title: 'item_name', subtitle: 'uom', shelf_code: 'shelf_code', barcode: 'barcode', price: 'price', stock: 'stock' }

describe('nameWithoutSize', () => {
  it.each([
    { name: 'strips a trailing size that matches the size field', title: 'Jogoo maize flour 2 kg', size: '2 kg', want: 'Jogoo maize flour' },
    { name: 'ignores case and spacing in the size', title: 'Sample milk 500  ML', size: '500 ml', want: 'Sample milk' },
    { name: 'keeps a title with no size in it', title: 'Jogoo maize flour', size: '2 kg', want: 'Jogoo maize flour' },
    { name: 'keeps a title that is only the size', title: '2 kg', size: '2 kg', want: '2 kg' },
    { name: 'keeps the title when there is no size', title: 'Sample milk 500 ml', size: '', want: 'Sample milk 500 ml' },
  ])('$name', ({ title, size, want }) => {
    expect(nameWithoutSize(title, size)).toBe(want)
  })
})

describe('productFromRow', () => {
  it.each([
    { name: 'a row with stock and price', row: { name: 'P1', item_name: 'Sample A', uom: '1 kg', shelf_code: 'SA1', price: '160.50', stock: 12 }, rate: '160.50', stock: 12, out: false, low: false },
    { name: 'stock at zero is out', row: { name: 'P2', item_name: 'Sample B', price: '5', stock: 0 }, rate: '5', stock: 0, out: true, low: false },
    { name: 'stock under the low line is low', row: { name: 'P3', item_name: 'Sample C', price: '5', stock: LOW_STOCK - 1 }, rate: '5', stock: LOW_STOCK - 1, out: false, low: true },
    { name: 'stock at the low line is not low', row: { name: 'P4', item_name: 'Sample D', price: '5', stock: LOW_STOCK }, rate: '5', stock: LOW_STOCK, out: false, low: false },
    { name: 'a blank stock is unknown, not out', row: { name: 'P5', item_name: 'Sample E', price: '5', stock: '' }, rate: '5', stock: null, out: false, low: false },
    { name: 'a missing price has no rate', row: { name: 'P6', item_name: 'Sample F' }, rate: null, stock: null, out: false, low: false },
    { name: 'a non-decimal price has no rate', row: { name: 'P7', item_name: 'Sample G', price: '1,20' }, rate: null, stock: null, out: false, low: false },
  ])('$name', ({ row, rate, stock, out, low }) => {
    const product = productFromRow(row as CatalogueRow, bindings)
    expect(product).toMatchObject({ rate, stock, outOfStock: out, lowStock: low })
  })

  it('takes the key from the name by default and the title from the title binding', () => {
    expect(productFromRow({ name: 'P9', item_name: 'Sample H' }, bindings)).toMatchObject({ key: 'P9', title: 'Sample H' })
  })

  it('shows the sku when there is no shelf code, never the barcode', () => {
    const skuBindings = { ...bindings, sku: 'sku' }
    expect(productFromRow({ name: 'P10', item_name: 'Sample I', sku: 'SK-600', barcode: '600' }, skuBindings).code).toBe('SK-600')
    expect(productFromRow({ name: 'P11', item_name: 'Sample J', barcode: '600' }, bindings).code).toBe('')
  })

  it('keeps the title exactly as the title binding gives it, the unit is not appended', () => {
    expect(productFromRow({ name: 'P12', item_name: 'Sample K', uom: '2 kg' }, bindings)).toMatchObject({ title: 'Sample K', size: '2 kg' })
  })
})

describe('rankPositions', () => {
  it('numbers the rank rows from 1 in their order', () => {
    const ranks = rankPositions([{ name: 'P2' }, { name: 'P1' }], {})
    expect([...ranks!.entries()]).toEqual([['P2', 1], ['P1', 2]])
  })

  it('is undefined when the rank resource is not bound', () => {
    expect(rankPositions(undefined, {})).toBeUndefined()
  })

  it('keeps the first position of a repeated key', () => {
    expect(rankPositions([{ name: 'P1' }, { name: 'P1' }], {})!.get('P1')).toBe(1)
  })
})

describe('titleParts', () => {
  it.each([
    { name: 'highlights each word that starts with a typed word', title: 'Jogoo maize flour', query: 'flo', hits: ['flour'] },
    { name: 'ignores accents and case', title: 'Café Crème', query: 'CREME', hits: ['Crème'] },
    { name: 'no hit when nothing matches', title: 'Milk', query: 'bread', hits: [] },
    { name: 'a title with no query is all plain', title: 'Milk', query: '', hits: [] },
  ])('$name', ({ title, query, hits }) => {
    const parts = titleParts(title, query)
    expect(parts.filter((part) => part.hit).map((part) => part.text)).toEqual(hits)
    expect(parts.map((part) => part.text).join('')).toBe(title)
  })
})

describe('soldAgo', () => {
  const now = Date.UTC(2026, 10, 17, 12)
  it.each([
    { name: 'under a minute reads as one minute', ago: 20_000, text: 'Sold 1 min ago' },
    { name: 'minutes', ago: 2 * 60_000, text: 'Sold 2 min ago' },
    { name: 'one hour', ago: 61 * 60_000, text: 'Sold 1 hour ago' },
    { name: 'several hours', ago: 5 * 3_600_000, text: 'Sold 5 hours ago' },
    { name: 'yesterday', ago: 30 * 3_600_000, text: 'Sold yesterday' },
    { name: 'days', ago: 4 * 86_400_000, text: 'Sold 4 days ago' },
  ])('$name', ({ ago, text }) => {
    expect(soldAgo(now - ago, now)).toBe(text)
  })
})

describe('favouritePosition', () => {
  it.each([
    { name: 'a number is the position', value: 3, position: 3 },
    { name: 'a numeric string is the position', value: '12', position: 12 },
    { name: 'zero is not a favourite', value: 0, position: undefined },
    { name: 'a blank is not a favourite', value: '', position: undefined },
    { name: 'a plain flag sorts after numbered positions', value: true, position: Number.MAX_SAFE_INTEGER },
  ])('$name', ({ value, position }) => {
    expect(favouritePosition(value)).toBe(position)
  })
})

describe('product lists', () => {
  const listBindings = { ...bindings, category: 'category', favourite: 'favourite' }
  const make = (key: string, title: string, extra: Partial<CatalogueRow> = {}) => productFromRow({ name: key, item_name: title, price: '1', ...extra }, listBindings)

  it('orders best sellers first, then in stock, then title', () => {
    const products = [make('A', 'Zed', { stock: 5 }), make('B', 'Bee', { stock: 0 }), make('C', 'Cat', { stock: 2 }), make('D', 'Ant', { stock: 2 })]
    const ranks = new Map([['C', 1]])
    expect([...products].sort(bestSellersFirst(ranks)).map((product) => product.key)).toEqual(['C', 'D', 'A', 'B'])
    expect([...products].sort(bestSellersFirst()).map((product) => product.key)).toEqual(['D', 'C', 'A', 'B'])
  })

  it('takes favourites in the owner order and drops the ones not marked', () => {
    const products = [make('A', 'One', { favourite: 3 }), make('B', 'Two'), make('C', 'Three', { favourite: 1 }), make('D', 'Four', { favourite: 0 })]
    expect(favouriteProducts(products, 'favourite', 12).map((product) => product.key)).toEqual(['C', 'A'])
    expect(favouriteProducts(products, undefined, 12)).toEqual([])
  })

  it('caps favourites at the limit', () => {
    const products = [make('A', 'One', { favourite: 1 }), make('B', 'Two', { favourite: 2 })]
    expect(favouriteProducts(products, 'favourite', 1).map((product) => product.key)).toEqual(['A'])
  })

  it('groups by category, labelled from the categories resource when it has a label', () => {
    const products = [make('A', 'x', { category: 'Flour' }), make('B', 'y', { category: 'Dairy' }), make('C', 'z', { category: 'Flour' }), make('D', 'w')]
    const labels = categoryLabels([{ name: 'Flour', category_name: 'Unga' }], 'category_name')
    expect(categoryGroups(products, labels)).toEqual([
      { value: 'Dairy', label: 'Dairy', count: 1 },
      { value: 'Flour', label: 'Unga', count: 2 },
    ])
  })

  it('reads category labels only when a label field is bound', () => {
    expect(categoryLabels([{ name: 'Flour', category_name: 'Unga' }], undefined).size).toBe(0)
  })

  it('resolves recent sales to products and skips ones no longer in the catalogue', () => {
    const products = [make('A', 'One'), make('B', 'Two')]
    expect(recentProducts([{ key: 'B', at: 2 }, { key: 'gone', at: 1 }, { key: 'A', at: 0 }], products, 6)).toEqual([
      { product: products[1], at: 2 },
      { product: products[0], at: 0 },
    ])
  })
})
