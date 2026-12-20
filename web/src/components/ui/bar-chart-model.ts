// Axis, label and text rules for the bar chart. Kept out of the component file so
// it exports only components.
import { format } from 'date-fns'
import { formatDisplayNumber } from '@/lib/formatters'
import { formatCurrency } from '@/lib/site-settings'

const NICE_STEPS = [1, 2, 5, 10]
// Up to this many buckets, each bar gets a weekday name. Past it, bars get day numbers and a month name where a month starts.
const WEEKDAY_LIMIT = 7
// Most axis labels one chart shows: a label takes about 40 px, and a phone has room for about six under a chart.
export const MAX_AXIS_LABELS = 6

/**
 * Top of the value axis: a round step so the largest value fits in about four steps.
 * 36,000 gives 40,000 (steps of 10,000). Never zero, so bars can divide by it.
 */
export function axisTop(max: number): number {
  if (!(max > 0)) return 1
  const want = max / 4
  const magnitude = 10 ** Math.floor(Math.log10(want))
  const step = NICE_STEPS.map((nice) => nice * magnitude).find((candidate) => candidate >= want) ?? 10 * magnitude
  return Math.ceil(max / step) * step
}

/** Axis labels from the top down: top, half, zero. */
export function axisTicks(top: number): number[] {
  return [top, top / 2, 0]
}

/** Short money for axis and rank labels: "KES 12k", "KES 1.5k", "KES 800". */
export function shortMoney(amount: number, currency: string): string {
  if (amount < 1000) return `${currency} ${formatDisplayNumber(Math.round(amount), { maximumFractionDigits: 0 })}`
  if (amount < 1_000_000) return `${currency} ${formatDisplayNumber(Math.round(amount / 100) / 10, { maximumFractionDigits: 1 })}k`
  return `${currency} ${formatDisplayNumber(Math.round(amount / 100_000) / 10, { maximumFractionDigits: 1 })}M`
}

/** What the value of a chart is: money in the site currency, or a plain count. */
export type ValueUnit = 'money' | 'count'

/** Short axis or rank label for a value: "KES 12k" for money, "12k" for a count. */
export function shortValue(amount: number, currency: string, unit: ValueUnit = 'money'): string {
  if (unit === 'money') return shortMoney(amount, currency)
  if (amount < 1000) return formatDisplayNumber(Math.round(amount), { maximumFractionDigits: 0 })
  return `${formatDisplayNumber(Math.round(amount / 100) / 10, { maximumFractionDigits: 1 })}k`
}

/** Full value for tooltips and screen readers: money in the site's precision, or the count. */
export function fullValue(amount: number, currency: string, precision: number | null | undefined, unit: ValueUnit = 'money'): string {
  return unit === 'money' ? formatCurrency(amount, currency, precision) : formatDisplayNumber(Math.round(amount), { maximumFractionDigits: 0 })
}

/** Full money for tooltips and screen readers, in the site's precision. */
export function fullMoney(amount: number, currency: string, precision?: number | null): string {
  return formatCurrency(amount, currency, precision)
}

/**
 * The label under each bar: weekday names when there are few bars; otherwise the day number, with the month name at the
 * first bar of each month ("1 Oct", then "8", "15"). Labels are thinned so no more than `max` show, and month starts win.
 * A null date (a bar that has none) gets no label.
 */
export function axisLabels(dates: readonly (Date | null)[], max = MAX_AXIS_LABELS): (string | null)[] {
  if (dates.length <= WEEKDAY_LIMIT) return dates.map((date) => (date ? format(date, 'EEE') : null))
  const candidates = dates.map((date, index) => ({ index, text: monthlyText(dates, index), monthStart: index === 0 || monthChanged(dates, index) }))
  const shown = thinned(candidates.filter((candidate) => candidate.text !== null), dates.length, max)
  return dates.map((_, index) => shown.get(index) ?? null)
}

function monthChanged(dates: readonly (Date | null)[], index: number): boolean {
  const before = dates[index - 1]
  const date = dates[index]
  return Boolean(date && before && date.getMonth() !== before.getMonth())
}

function monthlyText(dates: readonly (Date | null)[], index: number): string | null {
  const date = dates[index]
  if (!date) return null
  return index === 0 || monthChanged(dates, index) ? format(date, 'd MMM') : format(date, 'd')
}

// Keeps month starts first, then the other labels, each at least `gap` bars from the labels already kept.
function thinned(candidates: readonly { index: number; text: string | null; monthStart: boolean }[], count: number, max: number): Map<number, string> {
  const gap = Math.max(1, Math.ceil(count / max))
  const ordered = [...candidates].sort((a, b) => Number(b.monthStart) - Number(a.monthStart) || a.index - b.index)
  const kept = new Map<number, string>()
  for (const candidate of ordered) {
    if (kept.size >= max) break
    const clear = [...kept.keys()].every((index) => Math.abs(index - candidate.index) >= gap)
    if (clear && candidate.text !== null) kept.set(candidate.index, candidate.text)
  }
  return kept
}

/** "Mon 9 Nov" for a bar's day. */
export function dayText(date: Date): string {
  return format(date, 'EEE d MMM')
}

/** "Mon 9 Nov: KES 18,900, before KES 16,000". The before part only when given. */
export function barAriaLabel(day: string, value: string, before?: string): string {
  return `${day}: ${value}${before === undefined ? '' : `, before ${before}`}`
}
