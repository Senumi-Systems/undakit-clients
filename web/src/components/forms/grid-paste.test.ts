import { describe, expect, it } from 'vitest'
import type { Field } from '@/types/undakit'
import { coerceCell, planPaste } from './grid-paste'

const cols: Pick<Field, 'fieldname' | 'fieldtype' | 'read_only'>[] = [
  { fieldname: 'a', fieldtype: 'Data', read_only: false },
  { fieldname: 'q', fieldtype: 'Int', read_only: false },
  { fieldname: 'p', fieldtype: 'Currency', read_only: false },
  { fieldname: 'ro', fieldtype: 'Data', read_only: true },
]

describe('coerceCell', () => {
  it.each([
    ['1,200', 'Int', '1200'],
    ['1.5', 'Int', null],
    ['$1,234.50', 'Currency', '1234.5'],
    ['abc', 'Float', null],
    ['2024-03-05', 'Date', '2024-03-05'],
    ['nope', 'Date', null],
    ['Yes', 'Check', '1'],
    [' keep ', 'Data', ' keep '],
  ])('%s as %s', (raw, t, want) => expect(coerceCell(raw, t)).toBe(want))
})

describe('planPaste', () => {
  it('maps rows/cols from focused cell, grows rows, skips invalid and read-only', () => {
    const r = planPaste('x\t2\t$3.50\r\ny\tbad\t4\tz\n', cols, 1, 0)
    expect(r.lastRow).toBe(2)
    expect(r.changes).toEqual([
      { row: 1, fieldname: 'a', value: 'x' },
      { row: 1, fieldname: 'q', value: '2' },
      { row: 1, fieldname: 'p', value: '3.5' },
      { row: 2, fieldname: 'a', value: 'y' },
      { row: 2, fieldname: 'p', value: '4' },
    ])
  })
  it('drops cells beyond the last column', () => {
    expect(planPaste('1\t2', cols, 0, 2).changes).toEqual([{ row: 0, fieldname: 'p', value: '1' }])
  })
})
