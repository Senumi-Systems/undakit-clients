import { describe, expect, it } from 'vitest'
import { constraintMessages, currencyTotals } from './child-totals'
import type { Field } from '@/types/undakit'

const f = (o: Partial<Field>) => ({ label: o.fieldname, ...o }) as Field

describe('child totals', () => {
  it('sums currency columns only, ignoring blanks', () => {
    const fields = [f({ fieldname: 'amount', fieldtype: 'Currency', label: 'Amount' }), f({ fieldname: 'qty', fieldtype: 'Int' })]
    const t = currencyTotals(fields, [{ amount: '10.5', qty: 2 }, { amount: '' }, { amount: 4 }])
    expect(t).toEqual([{ fieldname: 'amount', label: 'Amount', total: 14.5 }])
  })
  it('returns deduplicated constraint messages', () => {
    const field = f({ fieldname: 'x', constraints: [
      { type: 'min', message: 'Must be positive' }, { type: 'max', message: 'Must be positive' }, { type: 'regex', message: ' ' },
    ] })
    expect(constraintMessages(field)).toEqual(['Must be positive'])
  })
})
