import { describe, expect, it } from 'vitest'
import { formatRecordHistoryValue } from './formatters'

describe('formatRecordHistoryValue', () => {
  it('renders checkbox changes as plain language', () => {
    expect(formatRecordHistoryValue(true, 'Check')).toBe('Yes')
    expect(formatRecordHistoryValue(false, 'Check')).toBe('No')
  })

  it('uses the workspace currency for currency changes', () => {
    expect(formatRecordHistoryValue(1234.5, 'Currency', 'KES')).toContain('KES')
  })

  it('formats numbers and percentages consistently', () => {
    expect(formatRecordHistoryValue(1234, 'Int')).toBe(new Intl.NumberFormat().format(1234))
    expect(formatRecordHistoryValue(12.5, 'Percent')).toBe(`${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(12.5)}%`)
  })

  it('uses a compact placeholder for empty values and truncates long text', () => {
    expect(formatRecordHistoryValue('', 'Data')).toBe('—')
    expect(formatRecordHistoryValue('x'.repeat(100), 'Data')).toBe(`${'x'.repeat(80)}…`)
  })

  it('formats a date title for the record header', () => {
    expect(formatRecordHistoryValue('2026-10-29', 'Date')).not.toBe('2026-10-29')
  })
})
