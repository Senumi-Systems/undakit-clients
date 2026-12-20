import { describe, expect, it } from 'vitest'
import type { ApplicationCatalog, ApplicationCatalogQuery } from '@/generated/engine-v2'
import { defaultQueryName, missingRequiredInputs, recordHeaderInput, recordInputName, recordReads } from './query-defaults'

const query = (name: string, capability: string, schema = name): ApplicationCatalogQuery => ({ name, capability, input_schema: { id: schema, version: 1 } }) as ApplicationCatalogQuery
const catalog = {
  schemas: [
    { ref: { id: 'open_till', version: 1 }, schema: { properties: { shift: { type: 'string' } } } },
    { ref: { id: 'recent_sales', version: 1 }, schema: { properties: { register: { type: 'string' } } } },
    { ref: { id: 'strict', version: 1 }, schema: { properties: { shift: { type: 'string' } }, required: ['shift'] } },
    { ref: { id: 'none', version: 1 }, schema: { properties: {} } },
    { ref: { id: 'by_sale', version: 1 }, schema: { properties: { sale: { type: 'string' } }, required: ['sale'] } },
    { ref: { id: 'sale_and_more', version: 1 }, schema: { properties: { sale: { type: 'string' }, term: { type: 'string' } }, required: ['sale', 'term'] } },
    { ref: { id: 'by_name', version: 1 }, schema: { properties: { name: { type: 'string' } } } },
    { ref: { id: 'name_required', version: 1 }, schema: { properties: { name: { type: 'string' } }, required: ['name'] } },
  ],
} as unknown as ApplicationCatalog

describe('defaultQueryName', () => {
  const queries = [query('open_till', 'pos.till'), query('payments_by_method', 'pos.sales', 'none'), query('recent_sales', 'pos.sales')]
  it('prefers the list named after the page record type (name over capability), not the first tab', () => {
    expect(defaultQueryName(catalog, queries, 'Sale')).toBe('recent_sales')
    expect(defaultQueryName(catalog, queries, 'Till Session')).toBe('open_till')
  })
  it('skips queries that declare required inputs when nothing matches', () => {
    const list = [query('first', 'x.y', 'strict'), query('second', 'x.y', 'none')]
    expect(defaultQueryName(catalog, list, 'Unrelated')).toBe('second')
  })
  it('falls back to the first query', () => {
    expect(defaultQueryName(catalog, [query('only', 'a.b', 'strict')], 'Unrelated')).toBe('only')
    expect(defaultQueryName(catalog, [], 'Sale')).toBe('')
  })
})

describe('missingRequiredInputs', () => {
  it('names required inputs that have no value', () => {
    const fields = [{ name: 'shift', label: 'Shift', kind: 'string' as const, required: true }, { name: 'term', label: 'Term', kind: 'string' as const, required: false }]
    expect(missingRequiredInputs(fields, {})).toEqual(['Shift'])
    expect(missingRequiredInputs(fields, { shift: 'S1' })).toEqual([])
  })
})

describe('recordInputName', () => {
  it.each([['Sale', 'sale'], ['Till Session', 'till_session'], ['  Sale  ', 'sale'], ['', '']])('%j -> %j', (type, want) => {
    expect(recordInputName(type)).toBe(want)
  })
})

describe('recordReads', () => {
  const list = [query('recent_sales', 'pos.sales', 'none'), query('sale_items', 'pos.sales', 'by_sale'), query('sale_both', 'pos.sales', 'sale_and_more'), query('shift_lines', 'pos.till', 'strict'), query('my_sales', 'pos.sales', 'by_name')]
  it('keeps only queries whose single required input is the record key', () => {
    expect(recordReads(catalog, list, 'Sale').map((entry) => entry.name)).toEqual(['sale_items'])
    expect(recordReads(catalog, list, 'Shift').map((entry) => entry.name)).toEqual(['shift_lines'])
  })
  it('leaves out the page list and an unnamed record type', () => {
    expect(recordReads(catalog, list, 'Sale', 'sale_items')).toEqual([])
    expect(recordReads(catalog, list, '')).toEqual([])
  })
})

describe('recordHeaderInput', () => {
  it('asks for the record by name only when the list takes an optional name', () => {
    expect(recordHeaderInput(catalog, query('my_sales', 'pos.sales', 'by_name'), 'S1')).toEqual({ name: 'S1' })
    expect(recordHeaderInput(catalog, query('recent_sales', 'pos.sales', 'none'), 'S1')).toEqual({})
    expect(recordHeaderInput(catalog, query('closed', 'pos.till', 'name_required'), 'S1')).toEqual({})
  })
})
