import { describe, expect, it } from 'vitest'
import { executeLocalQuery } from './query-executor'

describe('executeLocalQuery', () => {
  it('filters records and calculates metrics', () => {
    const answer = executeLocalQuery({ resource: 'Employee', filters: [{ field: 'status', operator: 'equals', value: 'Active' }], groupBy: [], metrics: [{ type: 'count', label: 'Active' }], columns: ['name'], visualization: 'table' }, { data: [{ name: 'A', status: 'Active' }, { name: 'B', status: 'Inactive' }] })
    expect(answer.total).toBe(1)
    expect(answer.metrics[0].value).toBe(1)
  })
})
