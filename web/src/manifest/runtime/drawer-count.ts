/**
 * Note and coin arithmetic for counting a drawer. Values are exact decimal text and every sum runs in
 * integer units of the widest denomination scale, so nothing passes through a JS number.
 */

export interface Denomination {
  /** Exact decimal text of one note or coin, for example "1000" or "0.50". */
  value: string
  kind: 'note' | 'coin'
}

/** How many of each denomination were counted, keyed by the denomination's value text. */
export type DrawerCounts = Record<string, number>

const places = (text: string) => text.split('.')[1]?.length ?? 0
const scaleOf = (texts: string[]) => Math.max(0, ...texts.map(places))
const scaled = (text: string, scale: number) => {
  const [whole, fraction = ''] = text.split('.')
  return BigInt(whole + fraction.padEnd(scale, '0'))
}
const fromScaled = (value: bigint, scale: number) => {
  const digits = value.toString().padStart(scale + 1, '0')
  return scale ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}` : digits
}

/** Exact total of the counted lines, as decimal text. */
export function drawerTotal(denominations: Denomination[], counts: DrawerCounts): string {
  const scale = scaleOf(denominations.map((d) => d.value))
  return fromScaled(denominations.reduce((sum, d) => sum + scaled(d.value, scale) * BigInt(counts[d.value] ?? 0), 0n), scale)
}

/** Value of one line: the denomination times its count. */
export function drawerLine(value: string, count: number): string {
  const scale = places(value)
  return fromScaled(scaled(value, scale) * BigInt(count), scale)
}

/** Signed difference a minus b. The sign is -1, 0 or 1; the amount is its absolute value as decimal text. */
export function decimalDifference(a: string, b: string): { sign: -1 | 0 | 1; amount: string } {
  const scale = scaleOf([a, b])
  const diff = scaled(a, scale) - scaled(b, scale)
  return { sign: diff > 0n ? 1 : diff < 0n ? -1 : 0, amount: fromScaled(diff < 0n ? -diff : diff, scale) }
}

/** The lines the Engine takes as counts: denomination and quantity, zero lines left out. */
export function countLines(denominations: Denomination[], counts: DrawerCounts): { value: string; quantity: number }[] {
  return denominations.filter((d) => (counts[d.value] ?? 0) > 0).map((d) => ({ value: d.value, quantity: counts[d.value] }))
}
