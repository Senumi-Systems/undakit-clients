import { describe, expect, it } from 'vitest'
import { focusBarTransform, isCheckedValue, quickEntryInputType } from './record-table-cell'

describe('focusBarTransform', () => {
  it.each([
    [0, 'translateY(calc(38px + var(--ws-row-h) * 0))'],
    [3, 'translateY(calc(38px + var(--ws-row-h) * 3))'],
  ])('row %i glides the bar to its offset below the header', (index, expected) => {
    expect(focusBarTransform(index)).toBe(expected)
  })
})

describe('cell value helpers', () => {
  it.each([
    [{ fieldtype: 'Date' }, 'date'],
    [{ fieldtype: 'Currency' }, 'number'],
    [{ fieldtype: 'Data', options: 'Phone' }, 'tel'],
    [{ fieldtype: 'Data' }, 'text'],
  ])('input type for %j', (field, type) => {
    expect(quickEntryInputType(field)).toBe(type)
  })

  it.each([[1, true], ['yes', true], ['0', false], [null, false]])('checked value %j is %s', (value, checked) => {
    expect(isCheckedValue(value)).toBe(checked)
  })
})
