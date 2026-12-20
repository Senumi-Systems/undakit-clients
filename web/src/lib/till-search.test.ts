import { describe, expect, it } from 'vitest'
import { buildCatalogueIndex, searchCatalogue, splitQuantity, type SearchBindings } from './till-search'
import type { CatalogueRow } from './till-catalogue'

const bindings: SearchBindings = { key: 'name', title: 'item_name', localName: 'local_name', shelfCode: 'shelf_code', barcode: 'barcode', stock: 'stock' }

// Sample words only: the search rules are generic, these rows just exercise them.
const rows: CatalogueRow[] = [
  { name: 'P1', item_name: 'Jogoo 2kg', local_name: 'Unga wa jogoo', shelf_code: 'JGO2KG', barcode: '5901234567890', stock: 12 },
  { name: 'P2', item_name: 'Unga Ngano 2kg', shelf_code: 'UNG2KG', barcode: '6000000000011', stock: 0 },
  { name: 'P3', item_name: 'Sukari 1kg', shelf_code: 'SUK1KG', barcode: '6000000000028', stock: 5 },
  { name: 'P4', item_name: 'Maziwa Fresh 500ml', local_name: 'Maziwa', stock: 3 },
  { name: 'P5', item_name: 'Mkate Mzima', stock: 8 },
  { name: 'P6', item_name: 'Café Crème', stock: 4 },
]
const index = buildCatalogueIndex(rows, bindings)
const titles = (text: string, options?: Parameters<typeof searchCatalogue>[2]) => searchCatalogue(index, text, options).items.map((hit) => hit.title)

describe('searchCatalogue matching', () => {
  it.each([
    { name: 'a word matches in the title, in stock first', text: 'unga', expected: ['Jogoo 2kg', 'Unga Ngano 2kg'] },
    { name: 'any word order', text: 'ngano unga', expected: ['Unga Ngano 2kg'] },
    { name: 'a word start', text: 'jog', expected: ['Jogoo 2kg'] },
    { name: 'a word start in a second word', text: 'mzi', expected: ['Mkate Mzima'] },
    { name: 'the local name matches', text: 'wa', expected: ['Jogoo 2kg'] },
    { name: 'case is ignored', text: 'CREME', expected: ['Café Crème'] },
    { name: 'accents are ignored', text: 'cafe', expected: ['Café Crème'] },
    { name: 'a shelf code matches exactly', text: 'jgo2kg', expected: ['Jogoo 2kg'] },
    { name: 'a shelf code matches by its first three characters', text: 'jgo', expected: ['Jogoo 2kg'] },
    { name: 'a barcode matches exactly', text: '5901234567890', expected: ['Jogoo 2kg'] },
    { name: 'the last four digits of a barcode match', text: '7890', expected: ['Jogoo 2kg'] },
    { name: 'fewer than four trailing digits do not match a barcode', text: '890', expected: [] },
    { name: 'a word that is in no row matches nothing', text: 'xyz', expected: [] },
    { name: 'an empty search matches nothing', text: '   ', expected: [] },
  ])('$name', ({ text, expected }) => {
    expect(titles(text)).toEqual(expected)
  })
})

describe('quantity typed first', () => {
  it.each([
    { name: 'a quantity then one word', text: '3 unga', quantity: 3, expected: ['Jogoo 2kg', 'Unga Ngano 2kg'] },
    { name: 'a quantity then words and a number', text: '3 jogoo 2', quantity: 3, expected: ['Jogoo 2kg'] },
    { name: 'a bare number is a code, not a quantity', text: '3', quantity: undefined, expected: [] },
    { name: 'a leading zero is not a quantity', text: '03 unga', quantity: undefined, expected: [] },
    { name: 'a four-digit leading number is not a quantity', text: '1234 unga', quantity: undefined, expected: [] },
  ])('$name', ({ text, quantity, expected }) => {
    const result = searchCatalogue(index, text)
    expect(result.quantity).toBe(quantity)
    expect(result.items.map((hit) => hit.title)).toEqual(expected)
  })
})

describe('ranking', () => {
  const ranked = buildCatalogueIndex([
    { name: 'A', item_name: 'Mkate A', stock: 1 },
    { name: 'B', item_name: 'Mkate B', stock: 1 },
    { name: 'C', item_name: 'Mkate C', stock: 0 },
  ], bindings)
  const order = (options?: Parameters<typeof searchCatalogue>[2]) => searchCatalogue(ranked, 'mkate', options).items.map((hit) => hit.key)

  it.each([
    { name: 'no rank map: in stock first, then title', options: undefined, expected: ['A', 'B', 'C'] },
    { name: 'rank map puts best sellers first, even out of stock', options: { ranks: new Map([['C', 1], ['B', 2]]) }, expected: ['C', 'B', 'A'] },
    { name: 'unranked items follow ranked ones', options: { ranks: new Map([['B', 1]]) }, expected: ['B', 'A', 'C'] },
  ])('$name', ({ options, expected }) => {
    expect(order(options)).toEqual(expected)
  })

  it('an exact word beats a word start, even when the start is the better seller', () => {
    const tiers = buildCatalogueIndex([
      { name: 'S', item_name: 'Maziwa Fresh', stock: 1 },
      { name: 'E', item_name: 'Mazi', stock: 1 },
    ], bindings)
    const result = searchCatalogue(tiers, 'mazi', { ranks: new Map([['S', 1], ['E', 9]]) })
    expect(result.items.map((hit) => hit.key)).toEqual(['E', 'S'])
    expect(result.items.map((hit) => hit.match)).toEqual(['exact', 'start'])
  })

  it('a word start beats a shelf code', () => {
    const tiers = buildCatalogueIndex([
      { name: 'C', item_name: 'Pack', shelf_code: 'SUK1KG', stock: 1 },
      { name: 'W', item_name: 'Sukari 1kg', stock: 1 },
    ], bindings)
    expect(searchCatalogue(tiers, 'suk', { ranks: new Map([['C', 1]]) }).items.map((hit) => hit.key)).toEqual(['W', 'C'])
  })
})

describe('out of stock', () => {
  it.each([
    { name: 'a zero-stock item is still returned and flagged', text: 'ngano', outOfStock: true },
    { name: 'an item with stock is not flagged', text: 'sukari', outOfStock: false },
  ])('$name', ({ text, outOfStock }) => {
    const result = searchCatalogue(index, text)
    expect(result.total).toBe(1)
    expect(result.items[0].outOfStock).toBe(outOfStock)
  })
})

describe('in stock only', () => {
  it('drops out-of-stock matches and counts only what is left', () => {
    const result = searchCatalogue(index, 'unga', { inStockOnly: true })
    expect(result.items.map((hit) => hit.title)).toEqual(['Jogoo 2kg'])
    expect(result.total).toBe(1)
  })

  it('leaves out-of-stock items in place when the filter is off', () => {
    expect(searchCatalogue(index, 'unga').total).toBe(2)
  })
})

describe('quantity split', () => {
  it.each([
    { name: 'a leading quantity and the rest', text: '3 jogoo 2', quantity: 3, query: 'jogoo 2' },
    { name: 'no quantity', text: 'jogoo', quantity: undefined, query: 'jogoo' },
    { name: 'a bare number stays the query', text: '6110000', quantity: undefined, query: '6110000' },
  ])('$name', ({ text, quantity, query }) => {
    expect(splitQuantity(text)).toEqual({ quantity, query })
  })
})

describe('typo suggestion', () => {
  it.each([
    { name: 'one letter off', text: 'jogxo', suggestion: 'jogoo' },
    { name: 'a swapped pair', text: 'mkaet', suggestion: 'mkate' },
    { name: 'keeps the typed quantity', text: '3 jogxo', suggestion: '3 jogoo' },
    { name: 'no word within two edits', text: 'zzzzz', suggestion: undefined },
    { name: 'short words are not corrected', text: 'ab', suggestion: undefined },
    { name: 'no suggestion when something matches', text: 'unga', suggestion: undefined },
  ])('$name', ({ text, suggestion }) => {
    expect(searchCatalogue(index, text).suggestion).toBe(suggestion)
  })
})

describe('result shape', () => {
  it('trims items to the limit but counts every match', () => {
    const result = searchCatalogue(index, 'unga', { limit: 1 })
    expect(result.items).toHaveLength(1)
    expect(result.total).toBe(2)
  })

  it('returns the hit fields the list needs', () => {
    const [hit] = searchCatalogue(index, 'sukari').items
    expect(hit).toMatchObject({ key: 'P3', title: 'Sukari 1kg', match: 'exact', outOfStock: false })
    expect(hit.row).toBe(rows[2])
  })
})

describe('performance', () => {
  const words = ['sukari', 'unga', 'mkate', 'maziwa', 'chai']
  const big = buildCatalogueIndex(Array.from({ length: 5000 }, (_, i) => ({
    name: `R${i}`,
    item_name: `${words[i % 5]} ${i} ${i % 7}kg`,
    shelf_code: `S${i.toString(36).toUpperCase()}`,
    barcode: String(6000000000000 + i),
    stock: i % 4,
  })), bindings)

  it.each(['m', 'ma', 'maz', 'maziwa 2', '3 maziwa', 'unga 4', '6000000000042'])('keystroke %s finishes well under 100 ms', (text) => {
    const started = performance.now()
    searchCatalogue(big, text, { ranks: new Map([['R10', 1]]), limit: 8 })
    expect(performance.now() - started).toBeLessThan(100)
  })
})
