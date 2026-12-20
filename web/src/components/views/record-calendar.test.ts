import { describe, expect, it } from 'vitest'
import {
  addDays,
  calendarDays,
  calendarHours,
  calendarTitle,
  clockTime,
  dayKey,
  eventTop,
  movePlace,
  placeLabel,
  placeOf,
  shiftAnchor,
  valueOf,
  weekStart,
  type CalendarMode,
} from './record-calendar'

describe('calendarDays', () => {
  it.each([
    ['a month starts on the Monday of its first week', 'month', '2026-11-16', { first: '2026-10-26', length: 42 }],
    ['a week runs Monday to Sunday', 'week', '2026-11-18', { first: '2026-11-16', length: 7 }],
    ['a day is the day itself', 'day', '2026-11-18', { first: '2026-11-18', length: 1 }],
  ] as const)('%s', (_name, mode, anchor, expected) => {
    const days = calendarDays(anchor, mode)
    expect(days[0]).toBe(expected.first)
    expect(days).toHaveLength(expected.length)
  })

  it('starts a week on Monday even when the anchor is a Sunday', () => {
    expect(weekStart('2026-11-22')).toBe('2026-11-16')
  })
})

describe('calendarTitle', () => {
  it.each([
    ['a month', 'month', '2026-11-16', 'November 2026'],
    ['a week', 'week', '2026-11-18', '16 to 22 November 2026'],
    ['a week across two months', 'week', '2026-10-29', '26 Oct to 1 November 2026'],
    ['a day', 'day', '2026-11-16', 'Mon 16 Nov 2026'],
  ] as const)('reads the title for %s', (_name, mode, anchor, expected) => {
    expect(calendarTitle(anchor, mode as CalendarMode)).toBe(expected)
  })
})

describe('shiftAnchor', () => {
  it('moves by a month, a week or a day, landing on the first of a month', () => {
    expect(shiftAnchor('2026-11-30', 'month', 1)).toBe('2026-12-01')
    expect(shiftAnchor('2026-11-16', 'week', -1)).toBe('2026-11-09')
    expect(shiftAnchor('2026-11-16', 'day', 1)).toBe('2026-11-17')
  })
})

describe('placeOf and valueOf', () => {
  it('reads a Date value as an all-day place', () => {
    expect(placeOf('2026-11-16', 'Date')).toEqual({ day: '2026-11-16', hour: null, minute: 0 })
  })

  it('reads a naive Datetime value as local time', () => {
    expect(placeOf('2026-11-16 14:30:00', 'Datetime')).toEqual({ day: '2026-11-16', hour: 14, minute: 30 })
  })

  it('is null for an empty or unreadable value', () => {
    expect(placeOf('', 'Date')).toBeNull()
    expect(placeOf('not a date', 'Datetime')).toBeNull()
  })

  it.each([
    ['a Date keeps only the day', 'Date', '2026-11-01', { day: '2026-11-20', hour: null, minute: 0 }, '2026-11-20'],
    ['a Datetime keeps its time when only the day moves', 'Datetime', '2026-11-01T09:15:00', { day: '2026-11-20', hour: null, minute: 0 }, '2026-11-20T09:15:00'],
    ['a Datetime takes a new hour', 'Datetime', '2026-11-01T09:15:00', { day: '2026-11-20', hour: 16, minute: 0 }, '2026-11-20T16:00:00'],
    ['a new Datetime without a time is midnight', 'Datetime', undefined, { day: '2026-11-20', hour: null, minute: 0 }, '2026-11-20T00:00:00'],
  ])('%s', (_name, fieldtype, current, place, expected) => {
    expect(valueOf(current, fieldtype, place)).toBe(expected)
  })
})

describe('movePlace', () => {
  it('moves a date-only place by days and leaves no hour to move', () => {
    expect(movePlace({ day: '2026-11-30', hour: null, minute: 0 }, { days: 1 })).toEqual({ day: '2026-12-01', hour: null, minute: 0 })
  })

  it('carries an hour move across midnight into the next day', () => {
    expect(movePlace({ day: '2026-11-16', hour: 23, minute: 30 }, { hours: 1 })).toEqual({ day: '2026-11-17', hour: 0, minute: 30 })
    expect(movePlace({ day: '2026-11-16', hour: 0, minute: 0 }, { hours: -1 })).toEqual({ day: '2026-11-15', hour: 23, minute: 0 })
  })

  it('ignores an hour move for a date-only place', () => {
    expect(movePlace({ day: '2026-11-16', hour: null, minute: 0 }, { hours: 1 })).toEqual({ day: '2026-11-16', hour: null, minute: 0 })
  })
})

describe('grid geometry and labels', () => {
  it('widens the hours to take in events outside 07:00 to 20:00', () => {
    expect(calendarHours([10, 14])).toEqual({ first: 7, last: 20 })
    expect(calendarHours([5, 21])).toEqual({ first: 5, last: 22 })
  })

  it('places an event by its hour and minute from the first hour', () => {
    expect(eventTop({ day: '2026-11-16', hour: 10, minute: 30 }, 7, 44)).toBe(3.5 * 44 + 1)
    expect(eventTop({ day: '2026-11-16', hour: null, minute: 0 }, 7, 44)).toBe(1)
  })

  it('writes clock times in 24-hour form', () => {
    expect(clockTime({ day: '2026-11-16', hour: 9, minute: 5 })).toBe('09:05')
    expect(placeLabel({ day: '2026-11-16', hour: 16, minute: 0 })).toBe('Mon 16 Nov, 16:00')
    expect(placeLabel({ day: '2026-11-16', hour: null, minute: 0 })).toBe('Mon 16 Nov')
  })
})

describe('calendar day keys', () => {
  it('round-trips a local day and adds days across a month end', () => {
    expect(dayKey(new Date(2026, 10, 16))).toBe('2026-11-16')
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
  })
})
