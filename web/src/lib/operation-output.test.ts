import { describe, expect, it } from 'vitest'
import { operationOutput, operationTotal } from './operation-output'
import { receiptReference } from '@/components/views/published/ReceiptSummary'

const result = { command: { id: 'c1' }, steps: [], output: { reference: 'REF-0001', total: 42.5 } }

describe('operationOutput', () => {
  it('reads the declared output map from result.output', () => {
    expect(operationOutput(result)).toEqual({ reference: 'REF-0001', total: 42.5 })
    expect(receiptReference(operationOutput(result))).toBe('REF-0001')
  })
  it('reads total_output from the nested output, not the top level', () => {
    expect(operationTotal(result, 'total')).toBe(42.5)
    expect(operationTotal({ total: 9, command: {}, steps: [], output: { total: 3 } }, 'total')).toBe(3)
    expect(operationTotal(result, undefined)).toBeUndefined()
  })
  it('accepts the Engine decimal-string total', () => {
    const engine = { command: 'pos.record_sale', steps: [], output: { reference: 'SALE-2026-00001', total: '745' } }
    expect(operationTotal(engine, 'total')).toBe('745')
    expect(operationTotal({ ...engine, output: { total: ' 180.500000000 ' } }, 'total')).toBe('180.500000000')
    expect(operationTotal({ ...engine, output: { total: '-12.5' } }, 'total')).toBe('-12.5')
  })
  it('ignores totals that are not finite decimals', () => {
    for (const total of ['', 'abc', 'NaN', 'Infinity', '1e3', '1,000', '12.', null, {}, Number.NaN]) {
      expect(operationTotal({ output: { total }, command: 'x', steps: [] }, 'total')).toBeUndefined()
    }
  })
  it('passes flat outputs through', () => {
    expect(operationTotal({ total: 7 }, 'total')).toBe(7)
  })
})
