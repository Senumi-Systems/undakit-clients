import { formatCurrency } from '@/lib/site-settings'
import { formatDisplayDate } from '@/lib/formatters'

// Published queries return exact decimals as strings ("48.000000000"). These
// helpers format them for display without a float round-trip.

const FRACTIONAL = /^-?\d+\.\d+$/
const INTEGRAL = /^-?\d+$/
const MONEY_NAME = /(^|_)(amount|debit|credit|price|total|cost|rate|balance|paid|tax|subtotal|discount|cash|float|refund|fee)(_|$)/i

export function isMoneyField(name: string): boolean {
  return MONEY_NAME.test(name)
}

/** True for a decimal string that carries a fractional part (identifiers like barcodes do not). */
export function isFractionalDecimal(value: unknown): value is string {
  return typeof value === 'string' && FRACTIONAL.test(value.trim())
}

/** Groups digits and trims trailing zeros; Intl formats the string exactly. */
export function formatDecimal(value: string | number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 20 }).format((typeof value === 'string' ? value.trim() : value) as number)
}

/** How a query value is shown: a plain number, money in the site currency, or a percentage. */
export type ValueFormat = 'number' | 'currency' | 'percent'

export interface QueryValueContext { currency?: string; precision?: number | null; format?: ValueFormat }

/** Display text for one published-query cell, chosen from the column name and value shape. */
export function formatQueryValue(field: string, value: unknown, ctx: QueryValueContext = {}): string {
  if (value === null || value === undefined || value === '') return '—'
  const date = formatDisplayDate(value, field)
  if (date) return date
  const money = ctx.format === 'currency' || isMoneyField(field)
  if (typeof value === 'string') {
    const decimal = FRACTIONAL.test(value.trim()) || (money && INTEGRAL.test(value.trim()))
    if (!decimal) return value
    return money ? formatCurrency(value, ctx.currency, ctx.precision) : formatDecimal(value)
  }
  if (typeof value === 'number') return money && ctx.format === 'currency' ? formatCurrency(value, ctx.currency, ctx.precision) : formatDecimal(value)
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}
