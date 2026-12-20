import type { BadgeTone } from '@/components/ui/primitives'

/** The calendar's three layouts: a month grid, a 7-day time grid, and one day. */
export type CalendarMode = 'month' | 'week' | 'day'

export const CALENDAR_MODES: readonly CalendarMode[] = ['month', 'week', 'day']

/** The first hour the time grid draws; it widens to take in any event outside 07:00 to 20:00. */
export const CALENDAR_FIRST_HOUR = 7
/** The hour the time grid ends at, exclusive. */
export const CALENDAR_LAST_HOUR = 20

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MONTHS_SHORT = MONTHS.map((month) => month.slice(0, 3))
const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Mon..Sun, Monday first, as the calendar's column headers read. */
export const CALENDAR_WEEKDAYS: readonly string[] = WEEKDAYS_SHORT

/** A day as `YYYY-MM-DD` in local time. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** The local midnight a `YYYY-MM-DD` key names. */
export function dayDate(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** The key `count` days after (or before, when negative) the given day. */
export function addDays(key: string, count: number): string {
  const date = dayDate(key)
  date.setDate(date.getDate() + count)
  return dayKey(date)
}

/** The Monday of the week that holds the given day. */
export function weekStart(key: string): string {
  return addDays(key, -((dayDate(key).getDay() + 6) % 7))
}

/** The days a layout draws for an anchor day: six weeks for the month, seven for the week, the day itself. */
export function calendarDays(anchor: string, mode: CalendarMode): string[] {
  if (mode === 'day') return [anchor]
  if (mode === 'week') return Array.from({ length: 7 }, (_, index) => addDays(weekStart(anchor), index))
  const first = dayDate(anchor)
  const firstOfMonth = dayKey(new Date(first.getFullYear(), first.getMonth(), 1))
  const start = weekStart(firstOfMonth)
  return Array.from({ length: 42 }, (_, index) => addDays(start, index))
}

/** Moves the anchor one month, week or day. */
export function shiftAnchor(anchor: string, mode: CalendarMode, direction: 1 | -1): string {
  if (mode === 'day') return addDays(anchor, direction)
  if (mode === 'week') return addDays(anchor, 7 * direction)
  const date = dayDate(anchor)
  const first = new Date(date.getFullYear(), date.getMonth() + direction, 1)
  return dayKey(first)
}

/** The heading over the calendar: "November 2026", "16 to 22 Nov 2026", or "Mon 16 Nov 2026". */
export function calendarTitle(anchor: string, mode: CalendarMode): string {
  const date = dayDate(anchor)
  if (mode === 'month') return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`
  if (mode === 'day') return `${dayLabel(anchor)} ${date.getFullYear()}`
  const days = calendarDays(anchor, 'week')
  const first = dayDate(days[0])
  const last = dayDate(days[days.length - 1])
  const from = `${first.getDate()}${first.getMonth() !== last.getMonth() ? ` ${MONTHS_SHORT[first.getMonth()]}` : ''}`
  return `${from} to ${last.getDate()} ${MONTHS[last.getMonth()]} ${last.getFullYear()}`
}

/** A day as "Mon 16 Nov", for labels and announcements. */
export function dayLabel(key: string): string {
  const date = dayDate(key)
  return `${WEEKDAYS_SHORT[(date.getDay() + 6) % 7]} ${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`
}

/** Where a record sits on the calendar: its day, and its hour and minute, or null for a date-only record. */
export interface CalendarPlace {
  day: string
  hour: number | null
  minute: number
}

/**
 * Reads a Date or Datetime value as a place. A value without a time is all-day (hour null).
 * Naive `YYYY-MM-DDTHH:mm` values read as local time, as the table reads them; values with a zone read in local time too.
 */
export function placeOf(value: unknown, fieldtype: string): CalendarPlace | null {
  const raw = String(value ?? '').trim()
  if (raw === '') return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { day: raw, hour: null, minute: 0 }
  const date = new Date(raw.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return null
  if (fieldtype !== 'Datetime') return { day: dayKey(date), hour: null, minute: 0 }
  return { day: dayKey(date), hour: date.getHours(), minute: date.getMinutes() }
}

/**
 * The value a place is stored as in a field of this type. A Date field keeps only the day. A Datetime
 * field with no hour keeps the time the record already has (midnight for a new one).
 */
export function valueOf(current: unknown, fieldtype: string, place: CalendarPlace): string {
  if (fieldtype !== 'Datetime') return place.day
  const existing = placeOf(current, 'Datetime')
  const hour = place.hour ?? existing?.hour ?? 0
  const minute = place.hour !== null ? place.minute : (existing?.minute ?? 0)
  return `${place.day}T${pad(hour)}:${pad(minute)}:00`
}

/** Moves a place by days and hours. Hours carry into the day; a date-only place has no hour to move. */
export function movePlace(place: CalendarPlace, change: { days?: number; hours?: number }): CalendarPlace {
  if (place.hour === null || !change.hours) return { ...place, day: addDays(place.day, change.days ?? 0) }
  const total = place.hour * 60 + place.minute + change.hours * 60
  const dayChange = Math.floor(total / 1440)
  const minutes = ((total % 1440) + 1440) % 1440
  return { day: addDays(place.day, dayChange + (change.days ?? 0)), hour: Math.floor(minutes / 60), minute: minutes % 60 }
}

/** The hours the time grid draws: from the first hour, or earlier when an event starts before it, to the last, or later. */
export function calendarHours(hours: readonly number[]): { first: number; last: number } {
  const first = Math.min(CALENDAR_FIRST_HOUR, ...hours)
  const last = Math.max(CALENDAR_LAST_HOUR, ...hours.map((hour) => hour + 1))
  return { first, last }
}

/** Where a timed event sits in the time grid, in pixels from the top of the grid, one hour is `rowHeight`. */
export function eventTop(place: CalendarPlace, firstHour: number, rowHeight: number): number {
  return ((place.hour ?? firstHour) - firstHour + place.minute / 60) * rowHeight + 1
}

/** The clock time as 24-hour "HH:MM". */
export function clockTime(place: CalendarPlace): string {
  return `${pad(place.hour ?? 0)}:${pad(place.minute)}`
}

/** A place as "Mon 16 Nov, 10:00", for toasts and labels. */
export function placeLabel(place: CalendarPlace): string {
  return `${dayLabel(place.day)}${place.hour === null ? '' : `, ${clockTime(place)}`}`
}

/** Colours an event by its status tone: the tint behind it and the bar on its left edge. */
export const calendarToneClass: Record<BadgeTone, { background: string; bar: string }> = {
  neutral: { background: 'bg-ws-slate-tint', bar: 'border-l-ws-slate' },
  info: { background: 'bg-ws-info-tint', bar: 'border-l-ws-info-ink' },
  success: { background: 'bg-ws-success-tint', bar: 'border-l-ws-success-ink' },
  warning: { background: 'bg-ws-amber-tint', bar: 'border-l-ws-amber-ink' },
  danger: { background: 'bg-ws-red-tint', bar: 'border-l-ws-red' },
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}
