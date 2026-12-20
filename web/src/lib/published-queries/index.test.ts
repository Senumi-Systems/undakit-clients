import { describe, expect, it } from 'vitest'
import type { ApplicationCatalog, ApplicationCatalogQuery } from '@/generated/engine-v2'
import { buildQueryInput, defaultInput, inputFieldsFor, rowsFromResult } from './index'

const query = { input_schema: { id: 's', version: 1 } } as ApplicationCatalogQuery
const catalog = { schemas: [{ ref: { id: 's', version: 1 }, schema: { required: ['status'], properties: { status: { type: 'string', enum: ['a', 'b'] }, min_total: { type: 'number' }, group_by: { type: 'string' }, open: { type: 'boolean' } } } }] } as unknown as ApplicationCatalog

describe('published queries', () => {
  it('derives input fields from the schema', () => {
    const fields = inputFieldsFor(catalog, query)
    expect(fields.map((f) => [f.name, f.kind, f.required])).toEqual([['status', 'enum', true], ['min_total', 'number', false], ['group_by', 'string', false], ['open', 'boolean', false]])
  })
  it('builds typed input and skips empties', () => {
    expect(buildQueryInput(inputFieldsFor(catalog, query), { status: 'a', min_total: '5', group_by: '', open: 'true' })).toEqual({ status: 'a', min_total: 5, open: true })
  })
  it('normalises result shapes', () => {
    expect(rowsFromResult([{ a: 1 }, { b: 2 }]).columns).toEqual(['a', 'b'])
    expect(rowsFromResult({ rows: [{ a: 1 }] }).rows).toHaveLength(1)
    expect(rowsFromResult({ total: 9 }).rows).toEqual([{ total: 9 }])
    expect(rowsFromResult(null).rows).toEqual([])
  })
})

describe('input defaults', () => {
  it('seeds input from schema defaults only', () => {
    const withDefaults = { schemas: [{ ref: { id: 's', version: 1 }, schema: { properties: { since: { type: 'string', default: '2026-01-01' }, limit: { type: 'integer', default: 5 }, term: { type: 'string' } } } }] } as unknown as ApplicationCatalog
    expect(defaultInput(inputFieldsFor(withDefaults, query))).toEqual({ since: '2026-01-01', limit: 5 })
    expect(defaultInput(inputFieldsFor(catalog, query))).toEqual({})
  })
})
