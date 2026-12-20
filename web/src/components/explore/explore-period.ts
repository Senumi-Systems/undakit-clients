// The days a time bucket covers: a period bar or row drills over its own days, clipped to the question's range.
import { addDays, endOfMonth, format, isValid, parseISO } from 'date-fns'
import type { Grain, Question } from './explore-model'

/** The last day a bucket starting on the given day covers: the day itself, six days on for a week, the month's last day. */
function bucketEnd(start: Date, grain: Exclude<Grain, 'range'>): Date {
  if (grain === 'day') return start
  return grain === 'week' ? addDays(start, 6) : endOfMonth(start)
}

/**
 * The days a time bucket covers, clipped to the question's range: one day, a week from its Monday, or a month. Undefined
 * when the clipped span is empty.
 */
export function bucketSpan(bucket: string, grain: Exclude<Grain, 'range'>, question: Pick<Question, 'from' | 'to'>): { from: string; to: string } | undefined {
  const start = parseISO(bucket.slice(0, 10))
  if (!isValid(start)) return undefined
  const end = bucketEnd(start, grain)
  // yyyy-MM-dd days compare as text.
  const first = format(start, 'yyyy-MM-dd')
  const last = format(end, 'yyyy-MM-dd')
  const from = first > question.from ? first : question.from
  const to = last < question.to ? last : question.to
  return from <= to ? { from, to } : undefined
}
