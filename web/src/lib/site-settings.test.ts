import { describe, expect, it } from 'vitest'
import { formatCurrency, resolvePrecision, withTextDenominations } from './site-settings'

describe('site settings currency formatting', () => {
  it('formats values with the selected ISO currency', () => {
    expect(formatCurrency(1234.5, 'USD')).toContain('$')
    expect(formatCurrency(1234.5, 'KES')).toContain('KES')
  })

  it('returns a safe placeholder for non-numeric values', () => {
    expect(formatCurrency('not-a-number', 'KES')).toBe('—')
  })
})

describe('currency precision', () => {
  it('prefers field precision over currency precision over 2', () => {
    expect(resolvePrecision(3, 0)).toBe(3)
    expect(resolvePrecision(undefined, 0)).toBe(0)
    expect(resolvePrecision(null, undefined)).toBe(2)
    expect(resolvePrecision(12, 0)).toBe(0)
  })

  it('formats with the resolved precision', () => {
    expect(formatCurrency(1234.5, 'JPY', 0)).toMatch(/1,235|1,234/)
    expect(formatCurrency(1.5, 'USD', 3)).toContain('1.500')
  })
})

describe('decimal-string money', () => {
  it('formats Engine decimal strings at the resolved precision', () => {
    expect(formatCurrency('745', 'KES')).toContain('745.00')
    expect(formatCurrency('180.000000000', 'KES')).toContain('180.00')
    expect(formatCurrency('1234.5', 'USD', 0)).toMatch(/1,23[45]/)
  })
  it('keeps digits beyond float precision for string input', () => {
    expect(formatCurrency('12345678901234567.89', 'USD')).toContain('12,345,678,901,234,567.89')
  })
})

describe('denominations from the Engine', () => {
  it.each([
    ['numbers become decimal text', [{ value: 1000, kind: 'note' }, { value: 0.5, kind: 'coin' }], ['1000', '0.5']],
    ['text stays as it is', [{ value: '50', kind: 'note' }], ['50']],
  ])('%s', (_, denominations, want) => {
    const out = withTextDenominations({ currency: 'KES', denominations } as never)
    expect(out.denominations?.map((d) => d.value)).toEqual(want)
  })

  it('leaves settings without denominations alone', () => {
    const settings = { currency: 'KES' }
    expect(withTextDenominations(settings)).toBe(settings)
  })
})
