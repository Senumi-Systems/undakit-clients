import { isValid, parse, parseISO } from 'date-fns'

export type DateMode = 'date' | 'datetime'

export const DATE_FORMAT = 'yyyy-MM-dd'
export const DATETIME_FORMAT = "yyyy-MM-dd'T'HH:mm"

// Stored date and datetime text to a Date, or null when it is empty or not a date.
// The API serializes SQL Date values as midnight UTC timestamps. The date portion
// is read as the calendar date instead of shifting through the browser's timezone.
export function parseDateValue(value: string, mode: DateMode): Date | null {
  if (!value) return null
  const dateValue = mode === 'date' ? value.match(/^(\d{4}-\d{2}-\d{2})(?:$|T)/)?.[1] : undefined
  if (dateValue) {
    const parsedDate = parse(dateValue, DATE_FORMAT, new Date())
    return isValid(parsedDate) ? parsedDate : null
  }
  if (mode === 'datetime' && value.includes('T')) {
    const parsedDateTime = parseISO(value)
    return isValid(parsedDateTime) ? parsedDateTime : null
  }
  const parsed = parse(value, mode === 'datetime' ? DATETIME_FORMAT : DATE_FORMAT, new Date())
  return isValid(parsed) ? parsed : null
}
