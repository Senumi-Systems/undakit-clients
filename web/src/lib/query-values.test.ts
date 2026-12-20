import { describe, expect, it } from 'vitest'
import { formatDecimal, formatQueryValue, isMoneyField } from './query-values'

describe('formatDecimal', () => {
  it('trims trailing zeros from Engine decimal strings', () => {
    expect(formatDecimal('48.000000000')).toBe('48')
    expect(formatDecimal('7.500000000')).toBe('7.5')
    expect(formatDecimal('1234.250000000')).toBe('1,234.25')
  })
  it('keeps digits beyond float precision', () => {
    expect(formatDecimal('12345678901234567.890000000')).toBe('12,345,678,901,234,567.89')
  })
})

describe('isMoneyField', () => {
  it.each(['total', 'price', 'expected_cash', 'opening_float', 'refund_total'])('treats %s as money', (name) => expect(isMoneyField(name)).toBe(true))
  it.each(['quantity', 'reorder_level', 'payment_count', 'sale_count', 'barcode'])('treats %s as a plain quantity', (name) => expect(isMoneyField(name)).toBe(false))
})

describe('formatQueryValue', () => {
  const ctx = { currency: 'KES', precision: 2 }
  it('formats money columns with the tenant currency and precision', () => {
    const text = formatQueryValue('total', '130.000000000', ctx)
    expect(text).toContain('KES')
    expect(text).toContain('130.00')
    expect(text).not.toContain('000000')
    expect(formatQueryValue('opening_float', '500', ctx)).toContain('500.00')
  })
  it('formats quantities without trailing zeros and without a currency', () => {
    expect(formatQueryValue('quantity', '48.000000000', ctx)).toBe('48')
    expect(formatQueryValue('reorder_level', '10.000000000', ctx)).toBe('10')
  })
  it('leaves identifiers that only look numeric untouched', () => {
    expect(formatQueryValue('barcode', '6001000000080', ctx)).toBe('6001000000080')
    expect(formatQueryValue('name', 'ITEM-0008', ctx)).toBe('ITEM-0008')
  })
  it('shows timestamps in a readable local form', () => {
    const text = formatQueryValue('creation', '2026-11-05T22:58:56.157706Z', ctx)
    expect(text).not.toContain('T22')
    expect(text).toMatch(/2026/)
  })
  it('shows a dash for empty values', () => {
    expect(formatQueryValue('total', null, ctx)).toBe('—')
  })
})
