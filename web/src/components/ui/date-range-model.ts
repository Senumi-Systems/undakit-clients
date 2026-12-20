// Range rules for the date range control. Kept out of the component file so it
// exports only components.
import { addDays, differenceInCalendarDays, format, isValid, parse, startOfMonth } from 'date-fns'

export type RangePreset = 'today' | '7d' | '30d' | 'month' | 'custom'
export type Granularity = 'day' | 'week' | 'month'

export interface DateRange {
  /** Calendar day, yyyy-MM-dd. */
  from: string
  /** Calendar day, yyyy-MM-dd. Not before from. */
  to: string
  granularity: Granularity
  compare: boolean
}

const DATE = 'yyyy-MM-dd'
const DAY_LIMIT = 31
const WEEK_LIMIT = 183
const YEAR_LIMIT_DAYS = 366

/** Days in the range, both ends counted. */
export function spanDays(from: string, to: string): number {
  return differenceInCalendarDays(parseDay(to), parseDay(from)) + 1
}

// The grain a range is charted at: a day per bar up to a month, a week per bar up to about six months, then a month per bar.
export function granularityFor(from: string, to: string): Granularity {
  const days = spanDays(from, to)
  if (days <= DAY_LIMIT) return 'day'
  return days <= WEEK_LIMIT ? 'week' : 'month'
}

/** The from and to days of a preset, counted back from today (yyyy-MM-dd). */
export function presetDays(preset: Exclude<RangePreset, 'custom'>, today: string): { from: string; to: string } {
  const now = parseDay(today)
  const starts: Record<Exclude<RangePreset, 'custom'>, Date> = {
    today: now,
    '7d': addDays(now, -6),
    '30d': addDays(now, -29),
    month: startOfMonth(now),
  }
  return { from: format(starts[preset], DATE), to: today }
}

export type RangeError = 'Choose both dates.' | 'The end date is before the start date.' | 'Choose up to one year.'

/** The drawn message for a custom range, or null when it is usable. */
export function customRangeError(from: string, to: string): RangeError | null {
  if (!isDay(from) || !isDay(to)) return 'Choose both dates.'
  const days = differenceInCalendarDays(parseDay(to), parseDay(from))
  if (days < 0) return 'The end date is before the start date.'
  if (days > YEAR_LIMIT_DAYS) return 'Choose up to one year.'
  return null
}

function isDay(text: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && isValid(parseDay(text))
}

function parseDay(text: string): Date {
  return parse(text, DATE, new Date())
}
