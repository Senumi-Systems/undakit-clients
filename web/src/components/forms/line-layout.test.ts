import { describe, expect, it } from 'vitest'
import { applyLineLayout } from './line-layout'

const cols = ['note', 'qty', 'price', 'item'].map((fieldname) => ({ fieldname }))
const hint = { lines_path: 'lines', lookup_input: 'q', lookup_query: 'find', quantity_field: 'qty', item_map: { id: 'item', cost: 'price' } }

describe('applyLineLayout', () => {
  it('puts hinted columns first and focuses quantity', () => {
    const r = applyLineLayout(cols, hint, 'lines')
    expect(r.columns.map((c) => c.fieldname)).toEqual(['item', 'price', 'qty', 'note'])
    expect(r.focusColumn).toBe(2)
  })
  it.each([[undefined, 'lines'], [hint, 'other']])('is unchanged without a matching hint', (h, path) => {
    expect(applyLineLayout(cols, h, path)).toEqual({ columns: cols, focusColumn: 0 })
  })
  it('ignores hinted names that are not columns', () => {
    const r = applyLineLayout(cols, { ...hint, item_map: { x: 'nope' }, quantity_field: 'qty' }, 'lines')
    expect(r.columns.map((c) => c.fieldname)).toEqual(['qty', 'note', 'price', 'item'])
  })
})
