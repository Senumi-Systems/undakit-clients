import { formatDecimalText } from '@/lib/decimal-input'

// Text helpers for the money and phone box. Kept out of the component file so it
// exports only components.

export const MONEY_ERROR = 'Enter an amount, like 20,000.'
export const PHONE_ERROR = 'Enter a phone number, like 0712 345 678.'

export const PHONE_PREFIX = '+254'

/** Money display after leaving the field: thousands separators, fixed fraction digits. */
export function formatMoneyText(value: unknown, precision: number): string {
  const text = formatDecimalText(value, precision, precision)
  return text.replace(/^(-?)(\d+)/, (_, sign: string, integer: string) => `${sign}${integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`)
}

/** A Kenyan mobile number as typed (07…, 7… or +2547…) to +2547…, or null when it is not one. */
export function normalisePhone(text: string): string | null {
  const match = /^(?:\+254|0)?(7\d{8})$/.exec(text.replace(/[\s-]/g, ''))
  return match ? `${PHONE_PREFIX}${match[1]}` : null
}

/** Stored +254 number to the grouped local form shown on leave: "712 345 678". */
export function formatPhoneText(value: unknown): string {
  const text = String(value ?? '').trim()
  const local = text.startsWith(PHONE_PREFIX) ? text.slice(PHONE_PREFIX.length) : ''
  return /^\d{9}$/.test(local) ? `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}` : text
}
