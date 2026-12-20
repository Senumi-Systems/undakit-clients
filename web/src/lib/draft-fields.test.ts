import { describe, expect, it } from 'vitest'
import { changedDraftValues, editableDraftValues } from './draft-fields'

const fields = [
  { fieldname: 'product_name' },
  { fieldname: 'stock_qty', read_only: true },
  { fieldname: 'base_total', computed: '(round x 2)' },
]

describe('editableDraftValues', () => {
  it('keeps what a person typed', () => {
    expect(editableDraftValues(fields, { product_name: 'Soda' })).toEqual({ product_name: 'Soda' })
  })
  it('drops read-only, computed and system values', () => {
    expect(editableDraftValues(fields, { product_name: 'Soda', stock_qty: 52, base_total: 9, _version: 'v1', modified: 'x' })).toEqual({ product_name: 'Soda' })
  })
  it('copes with no draft', () => {
    expect(editableDraftValues(fields, null)).toEqual({})
  })
})

describe('changedDraftValues', () => {
  it('keeps only editable values that differ from the loaded record', () => {
    const original = { product_name: 'Soda', price: 100, stock_qty: 52 }
    expect(changedDraftValues([...fields, { fieldname: 'price' }], { product_name: 'Soda', price: 120, stock_qty: 40 }, original)).toEqual({ price: 120 })
  })
  it('is empty when nothing changed', () => {
    expect(changedDraftValues(fields, { product_name: 'Soda' }, { product_name: 'Soda' })).toEqual({})
  })
})
