import { describe, expect, it } from 'vitest'
import { format, parseISO } from 'date-fns'
import type { MetricRow, MetricSummary } from '@/lib/api/insights'
import {
  asOfText, changePercent, chartIsEmpty, chartSpan, compareFor, comparisonLabel, defaultDateRange, defaultRangeName, isRangeTooLarge,
  rankedRows, reportMatches, timeBars, valueText, OTHER_GROUP,
  changeFor, changeUnit, groupLabel, tileComparedWith, tileLabel, weekBefore,
  timeChartGrain,
  timeChartTitle,
} from './insights-model'

const row = (bucket: string, group: string[], values: (string | null)[], label?: string): MetricRow => ({ bucket, group, values, label })

describe('defaultRangeName', () => {
  it.each([
    ['today', 'today'],
    ['last_7_days', 'last_7_days'],
    ['this_month', 'this_month'],
    ['last_month', 'last_month'],
    ['last_quarter', 'last_30_days'],
    ['', 'today'],
  ])('maps %j to %s', (input, expected) => {
    expect(defaultRangeName(input)).toBe(expected)
  })
})

describe('defaultDateRange', () => {
  const today = '2026-11-21'
  it.each([
    ['today', '2026-11-21', '2026-11-21'],
    ['last_7_days', '2026-11-15', '2026-11-21'],
    ['last_30_days', '2026-10-23', '2026-11-21'],
    ['this_month', '2026-11-01', '2026-11-21'],
    ['last_month', '2026-10-01', '2026-10-31'],
  ] as const)('%s spans %s to %s', (name, from, to) => {
    expect(defaultDateRange(name, today)).toMatchObject({ from, to, compare: false })
  })

  it('keeps compare when asked', () => {
    expect(defaultDateRange('today', '2026-11-21', true).compare).toBe(true)
  })
})

describe('compareFor', () => {
  const range = (compare: boolean) => ({ from: '2026-11-01', to: '2026-11-07', granularity: 'day' as const, compare })
  it.each([
    [false, ''],
    [true, 'previous_period'],
  ])('compare on=%s gives %j', (on, expected) => {
    expect(compareFor(range(on))).toBe(expected)
  })
})

describe('comparisonLabel', () => {
  it.each([
    ['2026-11-21', '2026-11-21', 'the day before'],
    ['2026-11-15', '2026-11-21', 'the week before'],
    ['2026-11-01', '2026-11-30', 'the month before'],
    ['2026-10-23', '2026-11-21', 'the period before'],
  ])('%s to %s reads as %s', (from, to, expected) => {
    expect(comparisonLabel({ from, to })).toBe(expected)
  })
})

describe('chartSpan', () => {
  it('charts the seven days ending on a single day', () => {
    expect(chartSpan({ from: '2026-11-21', to: '2026-11-21', granularity: 'day', compare: false })).toMatchObject({ from: '2026-11-15', to: '2026-11-21' })
  })

  it('keeps any other range as it is', () => {
    const range = { from: '2026-11-01', to: '2026-11-21', granularity: 'day' as const, compare: false }
    expect(chartSpan(range)).toBe(range)
  })
})

describe('asOfText', () => {
  it('reads the time of an as_of stamp and gives nothing without one', () => {
    // The stamp is shown in the machine's zone, so the expectation uses the same zone.
    const stamp = '2026-11-21T19:14:02+03:00'
    expect(asOfText(stamp)).toBe(format(parseISO(stamp), 'HH:mm:ss'))
    expect(asOfText('2026-11-21T19:14:02')).toBe('19:14:02')
    expect(asOfText(undefined)).toBeNull()
    expect(asOfText('not a time')).toBeNull()
  })
})

describe('changePercent', () => {
  it.each([
    ['110', '100', 10],
    ['90', '100', -10],
    ['0', '0', null],
    ['5', '0', null],
    [null, '100', null],
    ['100', undefined, null],
    ['100', null, null],
  ] as const)('current %s vs previous %s is %s', (current, previous, expected) => {
    expect(changePercent(current, previous)).toBe(expected)
  })
})

describe('valueText', () => {
  const currency: MetricSummary = { name: 'sales', label: 'Sales', type: 'sum', format: 'currency', verified: true }
  const number: MetricSummary = { name: 'count', label: 'Count', type: 'count', format: 'number', verified: true }
  const percent: MetricSummary = { name: 'rate', label: 'Rate', type: 'ratio', format: 'percent', verified: true }
  const kilograms: MetricSummary = { name: 'produce_kg', label: 'Produce (kg)', type: 'sum', format: 'number', verified: true }
  it.each([
    [null, currency, '—'],
    [undefined, number, '—'],
    ['1234.5', number, '1,235'],
    ['576.8', number, '577'],
    ['12.5', kilograms, '12.5'],
    ['12.5', percent, '12.5%'],
  ] as const)('value %s draws %s', (value, metric, expected) => {
    expect(valueText(value, metric, 'KES', 2)).toBe(expected)
  })

  it('formats a currency value with the site currency', () => {
    expect(valueText('147842', currency, 'KES', 0)).toContain('147')
    expect(valueText('1234.5', currency, 'KES', 2)).toContain('1,234.50')
  })
})

describe('chartIsEmpty', () => {
  it.each([
    [[], true],
    [[null, '0'], true],
    [['0', undefined], true],
    [['0', '3'], false],
  ] as const)('%j is empty=%s', (values, expected) => {
    expect(chartIsEmpty(values)).toBe(expected)
  })
})

describe('timeBars', () => {
  it('orders buckets and aligns the period before by position', () => {
    const rows = [row('2026-11-02', [], ['20']), row('2026-11-01', [], ['10'])]
    const before = [row('2025-11-01', [], ['5']), row('2025-11-02', [], [null])]
    expect(timeBars(rows, before, 0)).toEqual([
      { date: '2026-11-01', value: 10, before: 5 },
      { date: '2026-11-02', value: 20, before: 0 },
    ])
  })

  it('leaves out the before series when compare is off', () => {
    expect(timeBars([row('2026-11-01', [], ['4'])], undefined, 0)).toEqual([{ date: '2026-11-01', value: 4 }])
  })
})

describe('groupLabel', () => {
  it.each([
    ['the Engine label first', { label: 'Sugar 1kg', labels: ['Other name'], group: ['ITEM-0002'] }, 'Sugar 1kg'],
    ['the record titles when there is no label', { labels: ['Sugar 1kg'], group: ['ITEM-0002'] }, 'Sugar 1kg'],
    ['the group key when there are no titles', { group: ['ITEM-0002'] }, 'ITEM-0002'],
    ['the bucket for an ungrouped row', { group: [] }, '2026-11-22'],
  ])('uses %s', (_, fields, want) => {
    expect(groupLabel({ bucket: '2026-11-22', values: [], ...fields })).toBe(want)
  })
})

describe('rankedRows', () => {
  it('ranks largest first and puts Other last whatever its size', () => {
    const rows = [
      row('', [OTHER_GROUP], ['900'], 'Other'),
      row('', ['b'], ['10'], 'Beta'),
      row('', ['a'], ['30'], 'Alpha'),
    ]
    expect(rankedRows(rows, 0)).toEqual([
      { key: 'a', label: 'Alpha', value: 30 },
      { key: 'b', label: 'Beta', value: 10 },
      { key: OTHER_GROUP, label: 'Other', value: 900 },
    ])
  })

  it('leaves out rows with no group value', () => {
    expect(rankedRows([row('2026-10-23', [''], ['0']), row('', ['a'], ['5'], 'Alpha')], 0)).toEqual([{ key: 'a', label: 'Alpha', value: 5 }])
  })

  it('draws a null value as zero', () => {
    expect(rankedRows([row('', ['x'], [null], 'X')], 0)).toEqual([{ key: 'x', label: 'X', value: 0 }])
  })
})

describe('last 3 months', () => {
  it('runs from the first day two months back to today, as the calendar months', () => {
    expect(defaultDateRange('last_3_months', '2026-11-21')).toMatchObject({ from: '2026-09-01', to: '2026-11-21' })
    expect(defaultRangeName('last_3_months')).toBe('last_3_months')
  })
})

describe('isRangeTooLarge', () => {
  it.each([
    [{ code: 'metrics.range_too_large' }, true],
    [{ code: 'other' }, false],
    [new Error('boom'), false],
    [null, false],
  ])('%j is range-too-large=%s', (error, expected) => {
    expect(isRangeTooLarge(error)).toBe(expected)
  })
})

describe('reportMatches', () => {
  it.each([
    ['', ['Shop insights'], true],
    ['  ', ['Shop insights'], true],
    ['SHOP', ['Shop insights'], true],
    ['insights', ['Shop insights'], true],
    ['at the till', ['Shop insights', 'Sales at the till.'], true],
    ['rent', ['Shop insights', undefined], false],
  ])('search %j over %j is %s', (search, texts, expected) => {
    expect(reportMatches(search, ...texts)).toBe(expected)
  })
})

describe('tile rules', () => {
  const sales = { name: 'sales', label: 'Sales', type: 'simple', format: 'currency', good: 'up', verified: true } as const
  const receipts = { name: 'receipts', label: 'Receipts', type: 'simple', format: 'number', good: 'up', verified: true } as const
  const average = { name: 'average_sale', label: 'Average sale', type: 'ratio', format: 'currency', good: 'up', verified: true } as const
  const today = { from: '2026-11-21', to: '2026-11-21', granularity: 'day' as const, compare: false }
  const month = { from: '2026-11-01', to: '2026-11-30', granularity: 'day' as const, compare: false }

  it('names a single day in the label of sums and counts, never of a ratio', () => {
    expect(tileLabel('Sales', sales, today)).toBe('Sales today')
    expect(tileLabel('Receipts', receipts, today)).toBe('Receipts today')
    expect(tileLabel('Average sale', average, today)).toBe('Average sale')
    expect(tileLabel('Sales', sales, month)).toBe('Sales')
  })

  it('compares every tile alike: a single day with the same weekday last week, a range with the period before', () => {
    expect(tileComparedWith(today)).toBe('last Sat')
    expect(tileComparedWith(today)).toBe('last Sat')
    expect(tileComparedWith(month)).toBe('the month before')
    expect(tileComparedWith(month)).toBe('the month before')
  })

  it('moves a single day back seven days for the comparison', () => {
    expect(weekBefore(today)).toMatchObject({ from: '2026-11-14', to: '2026-11-14', compare: false })
  })

  it('writes counts as whole differences and money and ratios as percents', () => {
    expect(changeUnit(receipts)).toBe('count')
    expect(changeUnit(sales)).toBe('percent')
    expect(changeUnit(average)).toBe('percent')
    expect(changeFor('38', '34', 'count')).toBe(4)
    expect(changeFor('110', '100', 'percent')).toBe(10)
    expect(changeFor('5', '0', 'count')).toBe(5)
    expect(changeFor('5', '0', 'percent')).toBeNull()
    expect(changeFor(null, '4', 'count')).toBeNull()
  })
})

describe('timeChartTitle', () => {
  it.each([
    { name: 'names the grain', title: 'Profit', grain: 'week' as const, want: 'Profit by week' },
    { name: 'replaces a grain the definition already wrote', title: 'Sales by day', grain: 'month' as const, want: 'Sales by month' },
    { name: 'a range has no grain to name', title: 'Sales', grain: 'range' as const, want: 'Sales' },
  ])('$name', ({ title, grain, want }) => {
    expect(timeChartTitle(title, grain)).toBe(want)
  })
})

describe('timeChartGrain', () => {
  const chart = (grain?: string) => ({ id: 'c', title: 'Sales', kind: 'bar', metrics: ['sales'], by: 'time', grain }) as Parameters<typeof timeChartGrain>[0]
  const span = (from: string, to: string, granularity: 'day' | 'week' | 'month' = 'day') => ({ from, to, granularity })
  it.each([
    { name: 'a day grain stays day within 31 bars', grain: 'day', range: span('2026-11-01', '2026-11-30'), want: 'day' },
    { name: 'a day grain coarsens to week past 31 days', grain: 'day', range: span('2026-10-01', '2026-11-30'), want: 'week' },
    { name: 'a day grain over three months becomes weeks', grain: 'day', range: span('2026-09-01', '2026-11-30'), want: 'week' },
    { name: 'a day grain over a year becomes months (53 weeks is too many bars)', grain: 'day', range: span('2025-11-17', '2026-11-16'), want: 'month' },
    { name: 'a week grain past 31 weeks becomes months', grain: 'week', range: span('2025-06-01', '2026-11-30'), want: 'month' },
    { name: 'no explicit grain follows the range', grain: undefined, range: span('2026-09-01', '2026-11-30', 'week'), want: 'week' },
  ])('$name', ({ grain, range, want }) => {
    expect(timeChartGrain(chart(grain), range)).toBe(want)
  })
})
