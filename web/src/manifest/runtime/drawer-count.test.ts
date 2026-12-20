import { describe, expect, it } from 'vitest'
import { countLines, decimalDifference, drawerLine, drawerTotal, type Denomination } from './drawer-count'

const kes: Denomination[] = [{ value: '1000', kind: 'note' }, { value: '200', kind: 'note' }, { value: '20', kind: 'coin' }]
const cents: Denomination[] = [{ value: '1', kind: 'coin' }, { value: '0.5', kind: 'coin' }]

describe('drawerTotal', () => {
  it.each([
    ['no counts', kes, {}, '0'],
    ['whole shillings', kes, { '1000': 2, '200': 1, '20': 3 }, '2260'],
    ['a count of zero adds nothing', kes, { '1000': 0, '20': 5 }, '100'],
    ['fraction denominations keep their scale', cents, { '1': 2, '0.5': 3 }, '3.5'],
    ['a single fraction coin', cents, { '0.5': 1 }, '0.5'],
    ['no denominations', [], {}, '0'],
  ])('%s', (_label, denominations, counts, expected) => {
    expect(drawerTotal(denominations, counts)).toBe(expected)
  })
})

describe('drawerLine', () => {
  it.each([
    ['1000', 2, '2000'],
    ['0.5', 3, '1.5'],
    ['20', 0, '0'],
  ])('%s x %i = %s', (value, count, expected) => {
    expect(drawerLine(value, count)).toBe(expected)
  })
})

describe('decimalDifference', () => {
  it.each([
    ['2000', '2000', 0, '0'],
    ['1800', '2000', -1, '200'],
    ['2150.50', '2000', 1, '150.50'],
  ])('%s against %s', (a, b, sign, amount) => {
    expect(decimalDifference(a, b)).toEqual({ sign, amount })
  })
})

describe('countLines', () => {
  it('lists only non-zero lines, largest first', () => {
    expect(countLines(kes, { '1000': 2, '200': 0, '20': 3 })).toEqual([{ value: '1000', quantity: 2 }, { value: '20', quantity: 3 }])
  })
})
