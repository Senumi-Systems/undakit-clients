import { describe, expect, it } from 'vitest'
import { formatNotificationTime } from './notification-time'

// Local time, so the calendar-day cases hold in any timezone.
const NOW = new Date(2026, 10, 16, 12, 0, 0).getTime()
const MIN = 60 * 1000
const HOUR = 60 * MIN

describe('formatNotificationTime', () => {
  it.each([
    ['30 seconds ago', NOW - 30 * 1000, 'Just now'],
    ['a value in the future', NOW + 5 * MIN, 'Just now'],
    ['1 minute ago', NOW - MIN, '1 min ago'],
    ['59 minutes ago', NOW - 59 * MIN, '59 min ago'],
    ['an hour ago', NOW - HOUR, '1 hour ago'],
    ['5 hours ago', NOW - 5 * HOUR, '5 hours ago'],
    ['yesterday late morning, past 24 hours', new Date(2026, 10, 15, 11, 0).getTime(), 'Yesterday'],
    ['the night before, under 24 hours', new Date(2026, 10, 15, 23, 0).getTime(), '13 hours ago'],
    ['early this morning', new Date(2026, 10, 16, 0, 30).getTime(), '11 hours ago'],
    ['3 days ago', new Date(2026, 10, 13, 12, 0).getTime(), '3 days ago'],
  ])('%s reads as designed', (_name, time, expected) => {
    expect(formatNotificationTime(new Date(time).toISOString(), NOW)).toBe(expected)
  })

  it('a week old or more is the calendar date', () => {
    const value = new Date(2026, 10, 6, 12, 0).toISOString()
    expect(formatNotificationTime(value, NOW)).toBe(new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)))
  })

  it.each([
    ['missing', undefined],
    ['unparseable', 'not a date'],
  ])('%s value gives null', (_name, value) => {
    expect(formatNotificationTime(value, NOW)).toBeNull()
  })
})
