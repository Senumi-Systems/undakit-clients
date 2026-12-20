// The Made of panel's text: the formula of a derived or ratio metric as an equation, and the sign each part carries in it.
import type { MetricPart } from '@/lib/api/insights'

const MINUS = '−'
const DIVIDE = '÷'

/**
 * The formula as an equation: "Net sales = Sales − Refunds" for a sum or difference, "Average sale = Sales ÷ Receipts" for a ratio.
 * Undefined when the parts are not a formula the panel can read (no parts, or a ratio without both roles).
 */
export function formulaOf(label: string, parts: readonly MetricPart[], labelOf: (metric: string) => string): string | undefined {
  const numerator = parts.find((part) => part.role === 'numerator')
  const denominator = parts.find((part) => part.role === 'denominator')
  if (numerator && denominator) return `${label} = ${labelOf(numerator.metric)} ${DIVIDE} ${labelOf(denominator.metric)}`
  if (parts.length === 0 || parts.some((part) => part.role !== undefined)) return undefined
  const terms = parts.map((part, index) => (index === 0 ? labelOf(part.metric) : `${partSign(part, index)} ${labelOf(part.metric)}`))
  return `${label} = ${terms.join(' ')}`
}

/** The sign a part shows before its label: none for the first part, "−" or "+" for a term, "÷" before a denominator. */
export function partSign(part: MetricPart, index: number): string {
  if (part.role === 'denominator') return DIVIDE
  if (index === 0 || part.role === 'numerator') return ''
  return part.sign === '-' ? MINUS : '+'
}
