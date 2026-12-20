/**
 * Text-level helpers for typed decimal entry. Money and quantity values are exact decimal strings,
 * so nothing here converts through a JS number.
 */

export interface DecimalEntryOptions {
  /** Maximum fraction digits (tenant currency or field precision). Undefined means unlimited. */
  precision?: number
  allowNegative: boolean
}

/**
 * Applies one edit to the text being typed. Returns the text to keep in the box, or `previous`
 * when the edit would be invalid (extra decimal separator, too many fraction digits, letters).
 */
export function nextDecimalText(previous: string, typed: string, opts: DecimalEntryOptions): string {
  const text = typed.replace(/\s/g, '')
  const negative = opts.allowNegative && text.startsWith('-')
  const body = negative ? text.slice(1) : text
  if (!/^\d*\.?\d*$/.test(body)) return previous
  const [rawInt, point, fraction = ''] = body.split(/(\.)/)
  if (opts.precision != null && fraction.length > opts.precision) return previous
  if (point && opts.precision === 0) return previous
  // Leading zeros collapse ("007" -> "7") but a single zero before the point stays.
  const integer = rawInt.replace(/^0+(?=\d)/, '')
  return `${negative ? '-' : ''}${integer}${point ?? ''}${fraction}`
}

/** Exact decimal string for the form state, or null while the text is empty or incomplete ("-", "."). */
export function decimalValue(text: string): string | null {
  const match = /^(-?)(\d*)(?:\.(\d*))?$/.exec(text)
  if (!match || (!match[2] && !match[3])) return null
  const [, sign, integer, fraction] = match
  const digits = `${integer || '0'}${fraction ? `.${fraction}` : ''}`
  return sign && /[1-9]/.test(digits) ? `-${digits}` : digits
}

/** Exact decimal string for a row value (Engine decimal string or plain number), or null when it is not one. */
export function exactDecimalText(value: unknown): string | null {
  if (typeof value === 'number') return Number.isFinite(value) && !/e/i.test(String(value)) && value >= 0 ? String(value) : null
  const text = typeof value === 'string' ? value.trim() : ''
  return /^\d+(\.\d+)?$/.test(text) ? text : null
}

/**
 * Normalises pasted text: spaces and grouping commas are dropped, a lone decimal comma becomes a point.
 * Returns null when the paste is not a plain number.
 */
export function pastedDecimalText(pasted: string): string | null {
  let text = pasted.trim().replace(/\s/g, '')
  if (text.includes(',') && text.includes('.')) text = text.replace(/,/g, '')
  else if (/^-?\d{1,3}(,\d{3})+$/.test(text)) text = text.replace(/,/g, '')
  else text = text.replace(',', '.')
  return /^-?(?:\d+\.?\d*|\.\d+)$/.test(text) ? text : null
}

/**
 * Display text for a stored decimal. With a precision, fraction digits are padded or rounded half away
 * from zero on the digit string. Without one, existing digits are kept and padded to `minFraction`.
 */
export function formatDecimalText(value: unknown, precision?: number, minFraction = 0): string {
  if (value == null || value === '') return ''
  const raw = String(value).trim()
  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(raw)
  if (!match) return Number.isFinite(Number(raw)) ? Number(raw).toFixed(precision ?? minFraction) : raw
  const [, sign, integer, fraction = ''] = match
  const target = precision ?? Math.max(minFraction, fraction.length)
  if (fraction.length <= target) return `${sign}${integer}${target ? `.${fraction.padEnd(target, '0')}` : ''}`
  const scaled = BigInt(integer + fraction.slice(0, target)) + (fraction.charCodeAt(target) >= 53 ? 1n : 0n)
  const digits = scaled.toString().padStart(target + 1, '0')
  const rounded = target ? `${digits.slice(0, -target)}.${digits.slice(-target)}` : digits
  return /[1-9]/.test(rounded) ? `${sign}${rounded}` : rounded
}
