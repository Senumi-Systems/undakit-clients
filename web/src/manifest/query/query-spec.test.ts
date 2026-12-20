import { describe, expect, it } from 'vitest'
import { validateQuerySpec, type QuerySpec } from './query-spec'

describe('query spec validation', () => {
  it('rejects fields outside the registered resource schema', () => {
    const query: QuerySpec = {
      resource: 'Expense Claim', filters: [{ field: 'secret', operator: 'equals', value: 'x' }],
      groupBy: ['department'], metrics: [{ type: 'sum', field: 'amount', label: 'Total' }],
      columns: ['name'], visualization: 'table',
    }
    expect(validateQuerySpec(query, ['name', 'department', 'amount'])).toEqual(['Unknown filter field: secret'])
  })
})
