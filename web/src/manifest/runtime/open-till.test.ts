import { describe, expect, it } from 'vitest'
import { countLines, type Denomination } from './drawer-count'
import { openingBody } from './open-till'

const kes: Denomination[] = [{ value: '1000', kind: 'note' }, { value: '200', kind: 'note' }, { value: '20', kind: 'coin' }]

describe('openingBody', () => {
  const counts = { '1000': 2, '200': 0, '20': 3 }

  it('adds counts only when the schema takes them', () => {
    const input = { register: 'REG-2', location: 'LOC-1' }
    const withCounts = openingBody({ input, amountField: 'opening_float', total: '2060', counts: countLines(kes, counts) })
    expect(withCounts).toEqual({ register: 'REG-2', location: 'LOC-1', opening_float: 2060, opening_counts: [{ denomination: 1000, quantity: 2 }, { denomination: 20, quantity: 3 }] })
    const withoutCounts = openingBody({ input, amountField: 'opening_float', total: '2060' })
    expect(withoutCounts).toEqual({ register: 'REG-2', location: 'LOC-1', opening_float: 2060 })
    expect(withoutCounts).not.toHaveProperty('opening_counts')
  })

  it('keeps a string amount when the schema types it so, and sends the note only when given', () => {
    expect(openingBody({ input: {}, amountField: 'opening_float', amountType: 'string', total: '5.00', note: 'took 200' })).toEqual({ opening_float: '5.00', opening_note: 'took 200' })
  })
})
