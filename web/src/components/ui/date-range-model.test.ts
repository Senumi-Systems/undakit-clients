// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { customRangeError, granularityFor, presetDays, spanDays } from './date-range-model'

const today = '2026-11-16'

describe('presetDays', () => {
  it.each([
    { preset: 'today' as const, from: '2026-11-16', to: '2026-11-16' },
    { preset: '7d' as const, from: '2026-11-10', to: '2026-11-16' },
    { preset: '30d' as const, from: '2026-10-18', to: '2026-11-16' },
    { preset: 'month' as const, from: '2026-11-01', to: '2026-11-16' },
  ])('$preset runs $from to $to', ({ preset, from, to }) => {
    expect(presetDays(preset, today)).toEqual({ from, to })
  })

  it('a 7-day preset counts seven days, both ends included', () => {
    const { from, to } = presetDays('7d', today)
    expect(spanDays(from, to)).toBe(7)
  })
})

describe('customRangeError', () => {
  it.each([
    { name: 'a valid range', from: '2026-11-01', to: '2026-11-16', error: null },
    { name: 'one day', from: '2026-11-16', to: '2026-11-16', error: null },
    { name: 'a missing start', from: '', to: '2026-11-16', error: 'Choose both dates.' },
    { name: 'a missing end', from: '2026-11-01', to: '', error: 'Choose both dates.' },
    { name: 'a malformed date', from: '2026-13-40', to: '2026-11-16', error: 'Choose both dates.' },
    { name: 'end before start', from: '2026-11-01', to: '2026-10-20', error: 'The end date is before the start date.' },
    { name: 'exactly 366 days apart', from: '2025-11-16', to: '2026-11-17', error: null },
    { name: 'more than a year', from: '2025-11-15', to: '2026-11-17', error: 'Choose up to one year.' },
  ])('$name', ({ from, to, error }) => {
    expect(customRangeError(from, to)).toBe(error)
  })
})

describe('granularityFor', () => {
  it.each([
    { from: '2026-11-16', to: '2026-11-16', want: 'day' },
    { from: '2026-11-01', to: '2026-12-01', want: 'day' },
    { from: '2026-11-01', to: '2026-12-02', want: 'week' },
    { from: '2025-11-17', to: '2026-11-16', want: 'month' },
    { from: '2026-06-01', to: '2026-11-30', want: 'week' },
    { from: '2026-06-01', to: '2026-12-01', want: 'month' },
  ])('$from to $to is $want', ({ from, to, want }) => {
    expect(granularityFor(from, to)).toBe(want)
  })
})
