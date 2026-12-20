import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { OperationReceipt } from '@/generated/engine-v2'
import { ReceiptSummary } from './ReceiptSummary'

function receipt(output: Record<string, unknown>): OperationReceipt {
  return {
    status: 'completed', operation_ref: 'pos.record_sale', execution_id: 'e1',
    output: { command: 'pos.record_sale', steps: [], output },
  } as unknown as OperationReceipt
}

function render(output: Record<string, unknown>, totalOutput?: string) {
  return renderToStaticMarkup(<ReceiptSummary receipt={receipt(output)} title="Record sale" currency="KES" totalOutput={totalOutput} />)
}

describe('ReceiptSummary', () => {
  it('shows the sale total when the Engine returns a decimal string', () => {
    const html = render({ reference: 'SALE-2026-00001', total: '745' }, 'total')
    expect(html).toContain('KES')
    expect(html).toContain('745.00')
    expect(html).toContain('SALE-2026-00001')
  })
  it('formats decimal-string money rows without the 9-decimal tail', () => {
    const html = render({ reference: 'RET-1', refund: '180.000000000', total: '180.000000000' }, 'total')
    expect(html).not.toContain('180.000000000</dd>')
    expect(html).toContain('180.00')
  })
  it('keeps the total row visible in the details when no total is declared', () => {
    expect(render({ reference: 'X-1', total: '745' })).toContain('745.00')
  })
})
