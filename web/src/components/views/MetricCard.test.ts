import { describe, expect, it } from 'vitest'
import { summarizeRows } from './MetricCard'

describe('standard record metrics', () => {
  it('uses the server total instead of counting only the current page', () => {
    expect(summarizeRows(
      [{ name: 'A' }, { name: 'B' }],
      { metric: 'count' },
      { total: 102 },
    )).toBe(102)
  })

  it('keeps filtered metrics local unless the resource supplies an aggregate', () => {
    expect(summarizeRows(
      [{ status: 'Open' }, { status: 'Closed' }],
      { metric: 'count', filter_field: 'status', filter_value: 'Open' },
      { total: 102 },
    )).toBe(1)
  })
})
