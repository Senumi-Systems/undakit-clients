// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { axisLabels, axisTicks, axisTop, barAriaLabel, dayText, fullValue, shortMoney } from './bar-chart-model'

// Monday 9 November 2026 is the first day of the week used below.
const monday = new Date(2026, 10, 9)

describe('axisTop', () => {
  it.each([
    { max: 36000, top: 40000 },
    { max: 10000, top: 10000 },
    { max: 10001, top: 15000 },
    { max: 8000, top: 8000 },
    { max: 500, top: 600 },
    { max: 147842, top: 150000 },
    { max: 0, top: 1 },
    { max: Number.NaN, top: 1 },
  ])('a largest value of $max gives an axis top of $top', ({ max, top }) => {
    expect(axisTop(max)).toBe(top)
  })

  it.each([1, 7, 36000, 99999, 2500000])('the top always reaches the largest value (%d)', (max) => {
    expect(axisTop(max)).toBeGreaterThanOrEqual(max)
  })
})

describe('axisTicks', () => {
  it('runs top, half, zero', () => {
    expect(axisTicks(40000)).toEqual([40000, 20000, 0])
  })
})

describe('shortMoney', () => {
  it.each([
    { amount: 12000, text: 'KES 12k' },
    { amount: 71760, text: 'KES 71.8k' },
    { amount: 1500, text: 'KES 1.5k' },
    { amount: 800, text: 'KES 800' },
    { amount: 0, text: 'KES 0' },
    { amount: 15_000_000, text: 'KES 15M' },
    { amount: 12_345_678.9, text: 'KES 12.3M' },
  ])('$amount reads "$text"', ({ amount, text }) => {
    expect(shortMoney(amount, 'KES').replace(/\s/g, ' ')).toBe(text)
  })
})

describe('axisLabels', () => {
  const run = (count: number, start = new Date(2026, 9, 1)) => axisLabels(Array.from({ length: count }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)))

  it('names the weekday for up to seven bars', () => {
    expect(run(7, new Date(2026, 10, 9))).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
  })

  it('shows the month at the first bar of a month and day numbers after it', () => {
    const labels = run(9, new Date(2026, 9, 1))
    expect(labels.at(0)).toBe('1 Oct')
    expect(labels.filter((label) => label !== null && /^\d+$/.test(label)).length).toBeGreaterThan(0)
  })

  it('thins labels to the maximum and keeps month starts', () => {
    const labels = run(31, new Date(2026, 9, 1))
    expect(labels.filter((label) => label !== null)).toHaveLength(6)
    expect(labels.at(0)).toBe('1 Oct')
    expect(labels.at(31 - 1)).not.toBeNull()
  })

  it('a bar with no date gets no label', () => {
    expect(axisLabels([null, new Date(2026, 9, 2)], 6)).toEqual([null, 'Fri'])
  })
})

describe('dayText', () => {
  it('reads a day as weekday, day and short month', () => {
    expect(dayText(monday)).toBe('Mon 9 Nov')
    expect(dayText(new Date(2026, 10, 14))).toBe('Sat 14 Nov')
  })
})

describe('barAriaLabel', () => {
  it.each([
    { value: 'KES 18,900', before: undefined, want: 'Mon 9 Nov: KES 18,900' },
    { value: 'KES 18,900', before: 'KES 16,000', want: 'Mon 9 Nov: KES 18,900, before KES 16,000' },
  ])('names the day, amount and before amount: $want', ({ value, before, want }) => {
    expect(barAriaLabel('Mon 9 Nov', value, before)).toBe(want)
  })
})

describe('fullValue', () => {
  it.each([
    { amount: 576.8, unit: 'count' as const, want: '577' },
    { amount: 1234, unit: 'count' as const, want: '1,234' },
  ])('a count of $amount reads as the whole number $want', ({ amount, unit, want }) => {
    expect(fullValue(amount, 'KES', 2, unit)).toBe(want)
  })
})
