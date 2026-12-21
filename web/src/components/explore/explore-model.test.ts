import { describe, expect, it } from 'vitest'
import type { ExploreRecordType, ExploreRow } from '@/lib/api/explore'
import {
  addFilter, barsOf, byText, chooseBy, chooseGrain, chooseRecord, chooseView, csvOf, defaultMeasure, drillOf, exploreSearchParams, metaLine, questionFrom, rangeTooLong, recordMatching,
  orderedMeasures, periodBars, removeFilter, requestFor, searchFor, splittableDimensions, tableLines, titleFor, topOf, unitOfResult, type Question,
} from './explore-model'

const TODAY = '2026-11-21'

const expenses: ExploreRecordType = {
  record_type: 'Expense',
  label: 'Expense',
  time_field: 'creation',
  measures: [
    { key: 'count', agg: 'count', label: 'Records', format: 'number' },
    { key: 'sum:amount', agg: 'sum', field: 'amount', label: 'Total amount', format: 'currency' },
  ],
  dimensions: [
    { path: 'category', label: 'Category', kind: 'Select', hops: 0 },
    { path: 'supplier', label: 'Supplier', kind: 'Link', hops: 0 },
    { path: 'supplier.town', label: 'Town', kind: 'Data', hops: 1, group: 'Supplier ›' },
  ],
}

const base: Question = {
  recordType: 'Expense', measure: 'sum:amount', by: '', grain: 'month', view: 'line', top: 10, filters: [], compare: false, choice: 'last_30_days', from: '2026-10-22', to: TODAY,
}

const row = (group: string[], values: (string | null)[], extra: Partial<ExploreRow> = {}): ExploreRow => ({ bucket: '2026-10-22', group, values, ...extra })

describe('drillOf', () => {
  const expense = expenses
  const bar = (group: string | undefined, other = false) => ({ key: group ?? 'total', label: group ?? 'Total', value: 38450, before: null, other, group })
  it.each([
    { name: 'a group drills to its records, with the range and the question filters', question: { ...base, by: 'category', grain: 'range' as const, view: 'bar' as const }, bar: bar('transport'), drilled: true },
    { name: 'the Other group has no single value to list', question: { ...base, by: 'category', grain: 'range' as const, view: 'bar' as const }, bar: bar(undefined, true), drilled: false },
    { name: 'a total over the range drills without a group', question: { ...base, by: '', grain: 'range' as const, view: 'bar' as const }, bar: bar(undefined), drilled: true },
    { name: 'a time bar with no bucket is not drilled', question: { ...base, by: '', grain: 'month' as const, view: 'bar' as const }, bar: bar(undefined), drilled: false },
    { name: 'a period bar drills over its own month', question: { ...base, from: '2026-08-01', by: '', grain: 'month' as const, view: 'bar' as const }, bar: { ...bar(undefined), bucket: '2026-09-01' }, drilled: true },
  ])('$name', ({ question, bar: row, drilled }) => {
    const target = drillOf(question, expense, row, 'Africa/Nairobi')
    expect(target !== undefined).toBe(drilled)
  })

  it.each([
    { name: 'a month drills over the whole month', grain: 'month' as const, bucket: '2026-09-01', from: '2026-08-01', to: '2026-11-21', want: { from: '2026-09-01', to: '2026-09-30' } },
    { name: 'a week drills from its Monday to Sunday', grain: 'week' as const, bucket: '2026-11-16', from: '2026-08-01', to: '2026-11-21', want: { from: '2026-11-16', to: '2026-11-21' } },
    { name: 'a day drills over that day', grain: 'day' as const, bucket: '2026-11-03', from: '2026-08-01', to: '2026-11-21', want: { from: '2026-11-03', to: '2026-11-03' } },
    { name: 'a first month starts at the question start, not before it', grain: 'month' as const, bucket: '2026-10-01', from: '2026-10-22', to: '2026-11-21', want: { from: '2026-10-22', to: '2026-10-31' } },
    { name: 'a last month ends at the question end', grain: 'month' as const, bucket: '2026-11-01', from: '2026-10-22', to: '2026-11-21', want: { from: '2026-11-01', to: '2026-11-21' } },
  ])('$name', ({ grain, bucket, from, to, want }) => {
    const target = drillOf({ ...base, by: '', grain, view: 'table', from, to }, expense, { key: bucket, label: 'Period', value: 1, before: null, other: false, group: undefined, bucket }, 'Africa/Nairobi')
    expect(target?.request).toMatchObject({ from: want.from, to: want.to, group: undefined })
  })

  it('a group names its group value and the question range', () => {
    const target = drillOf({ ...base, by: 'category', grain: 'range', view: 'bar' }, expense, bar('transport'), 'Africa/Nairobi')
    expect(target?.request).toMatchObject({ from: '2026-10-22', to: TODAY, group: { category: 'transport' } })
    expect(target?.rangeText).toBe('22 Oct – 21 Nov 2026')
  })
})

describe('questionFrom and searchFor', () => {
  it.each([
    ['empty URL opens on the last 3 months with a month line', {}, { choice: 'last_3_months', from: '2026-09-01', to: TODAY, grain: 'month', view: 'line', top: 10, compare: false }],
    ['unknown grain and view take defaults', { grain: 'hour', view: 'pie' }, { grain: 'month', view: 'line' }],
    ['Top 5 and show all are read', { top: '5' }, { top: 5 }],
    ['show all is read as zero', { top: '0' }, { top: 0 }],
    ['compare flag', { cmp: '1' }, { compare: true }],
    ['malformed filters are dropped', { f: '{not json' }, { filters: [] }],
  ])('%s', (_name, raw, expected) => {
    expect(questionFrom(raw, TODAY)).toMatchObject(expected)
  })

  it('round-trips the whole question through the URL', () => {
    const question: Question = { ...base, by: 'supplier.town', grain: 'range', view: 'bar', top: 5, compare: true, filters: [{ field: 'category', value: 'Rent', label: 'Rent', fieldLabel: 'Category' }] }
    const params = searchFor(question)
    expect(questionFrom(params, TODAY)).toMatchObject({ by: 'supplier.town', grain: 'range', view: 'bar', top: 5, compare: true, filters: question.filters })
  })

  it('keeps only known parameters, as text', () => {
    expect(exploreSearchParams({ rt: 'Expense', junk: 'x', top: 5, from: '' })).toEqual({ rt: 'Expense', top: '5' })
  })

  it('reads values the router parsed as JSON: numbers, booleans and lists', () => {
    const rule = { field: 'category', value: 'Rent', label: 'Rent', fieldLabel: 'Category' }
    expect(questionFrom({ top: 0, cmp: 1, f: [rule] }, TODAY)).toMatchObject({ top: 0, compare: true, filters: [rule] })
  })
})

describe('question rules', () => {
  it('picking a record resets measure, split and filters', () => {
    const next = chooseRecord({ ...base, by: 'category', filters: [{ field: 'category', value: 'Rent', label: 'Rent', fieldLabel: 'Category' }] }, expenses)
    expect(next).toMatchObject({ recordType: 'Expense', measure: 'sum:amount', by: '', filters: [] })
  })

  it.each([
    ['a split takes the range grain', { by: 'category' }, { by: 'category', grain: 'range', view: 'bar' }],
    ['a split turns a line into a bar', { by: 'category', view: 'line' as const }, { view: 'bar' }],
    ['no split on a bar becomes a line by month', { by: '', view: 'bar' as const, grain: 'range' as const }, { view: 'line', grain: 'month' }],
  ])('by: %s', (_name, change, expected) => {
    const start: Question = { ...base, ...change }
    expect(chooseBy(start, change.by)).toMatchObject(expected)
  })

  it('one value for the range draws a bar, not a line', () => {
    expect(chooseGrain(base, 'range')).toMatchObject({ grain: 'range', view: 'bar' })
  })

  it('a line needs time: a range becomes by month and a split is cleared', () => {
    expect(chooseView({ ...base, grain: 'range', view: 'bar' }, 'line')).toMatchObject({ view: 'line', grain: 'month' })
    expect(chooseView({ ...base, by: 'category', grain: 'range', view: 'bar' }, 'line')).toMatchObject({ by: '', view: 'line' })
  })

  it('one value per filter field: adding again replaces, removing clears', () => {
    const rent = { field: 'category', value: 'Rent', label: 'Rent', fieldLabel: 'Category' }
    const wages = { ...rent, value: 'Wages', label: 'Wages' }
    expect(addFilter(addFilter(base, rent), wages).filters).toEqual([wages])
    expect(removeFilter(addFilter(base, rent), 'category').filters).toEqual([])
  })

  it('defaults the measure to the first summing measure', () => {
    expect(defaultMeasure(expenses)).toBe('sum:amount')
  })
})

describe('request and limits', () => {
  it.each([
    ['one total by month', base, { grain: 'month' }],
    ['a split is one range with its top groups', { ...base, by: 'category', top: 5 as const }, { grain: 'range', dimensions: ['category'], top: 5 }],
    ['show all sends no top', { ...base, by: 'category', top: 0 as const }, { grain: 'range', dimensions: ['category'] }],
    ['compare asks for the period before', { ...base, compare: true }, { compare: 'previous_period' }],
  ])('%s', (_name, question, expected) => {
    expect(requestFor(question, expenses)).toMatchObject(expected)
  })

  it('sends the measure as an ad-hoc sum of the field', () => {
    expect(requestFor(base, expenses).measures).toEqual([{ record_type: 'Expense', agg: 'sum', field: 'amount' }])
  })

  it.each([
    { name: 'day over 366 days', grain: 'day' as const, from: '2025-01-01', to: '2026-11-21', over: true },
    { name: 'day of exactly 366 days is fine', grain: 'day' as const, from: '2025-11-21', to: '2026-11-21', over: false },
    { name: 'week over 157 weeks', grain: 'week' as const, from: '2023-01-01', to: '2026-11-21', over: true },
    { name: 'month over 120 months', grain: 'month' as const, from: '2016-01-01', to: '2026-11-21', over: true },
    { name: 'range has no limit', grain: 'range' as const, from: '2000-01-01', to: '2026-11-21', over: false },
  ])('$name', ({ grain, from, to, over }) => {
    expect(rangeTooLong(grain, from, to)).toBe(over)
  })
})

describe('bars, lines and tables', () => {
  it('sorts named groups largest first and keeps Other last', () => {
    const rows = [row(['A'], ['10']), row(['__other__'], ['99']), row(['B'], ['30'])]
    expect(barsOf(rows, undefined, 0, true).map((bar) => bar.label)).toEqual(['B', 'A', 'Other'])
  })

  it('names a split by the record title and a total as Total', () => {
    expect(barsOf([row(['c1'], ['5'], { labels: ['Rent'] })], undefined, 0, true)[0]?.label).toBe('Rent')
    expect(barsOf([row([], ['5'])], undefined, 0, false)[0]?.label).toBe('Total')
  })

  it('names the periods of an unsplit time question in time order', () => {
    const bars = barsOf([row([], ['7'], { bucket: '2026-10-01' }), row([], ['5'], { bucket: '2026-09-01' })], undefined, 0, false)
    expect(periodBars(bars, 'month').map((bar) => bar.label)).toEqual(['Sep', 'Oct'])
    expect(periodBars(barsOf([row([], ['5'])], undefined, 0, false), 'range').map((bar) => bar.label)).toEqual(['Total'])
  })

  it('a null period-before is no change, never zero', () => {
    const bars = barsOf([row(['A'], ['120'])], [row(['A'], [null])], 0, true)
    expect(tableLines(bars, 120)[0]?.change).toBeNull()
  })

  it('table lines show the share of the total', () => {
    expect(tableLines(barsOf([row(['A'], ['75']), row(['B'], ['25'])], undefined, 0, true), 100).map((line) => Math.round(line.share))).toEqual([75, 25])
  })

  it('CSV holds plain numbers with a units row', () => {
    const lines = tableLines(barsOf([row(['A'], ['1234.5'])], undefined, 0, true), 1234.5)
    expect(csvOf(lines, { name: 'Category', measure: 'Total amount', compare: false }, 'KES')).toBe('Name,Total amount,Share\n,KES,%\nA,1234.5,100')
  })

  it('keeps formula-like report labels inert in spreadsheet CSV exports', () => {
    const lines = [{ name: '=1+1', value: 2, share: 100, before: null, change: null }]
    expect(csvOf(lines, { name: 'Category', measure: 'Count', compare: false }, '')).toContain("'=1+1,2,100")
  })
})

describe('titles, labels and picks', () => {
  it.each([
    ['no split', base, 'Total amount of expenses'],
    ['split by category', { ...base, by: 'category' }, 'Total amount of expenses by category'],
    ['split through a link', { ...base, by: 'supplier.town' }, 'Total amount of expenses by supplier town'],
  ])('title: %s', (_name, question, expected) => {
    expect(titleFor(question, expenses)).toBe(expected)
  })

  it('reads a linked field as the link group and its name', () => {
    expect(byText(expenses, 'supplier.town')).toBe('Supplier › Town')
    expect(byText(expenses, '')).toBe('Nothing, one total')
  })

  it('states the period and the comparison in the meta line', () => {
    expect(metaLine({ ...base, choice: 'today', from: TODAY, to: TODAY, grain: 'range' }, TODAY)).toBe('Today: Sat 21 Nov 2026')
    expect(metaLine({ ...base, by: '', compare: true }, TODAY)).toContain('by month · compared with the period before')
  })

  it('picks the record a search names', () => {
    expect(recordMatching('expense claims', [expenses])?.record_type).toBe('Expense')
    expect(recordMatching('', [expenses])).toBeUndefined()
  })

  it('maps Groups values to top counts', () => {
    expect([topOf('0'), topOf('5'), topOf('10'), topOf('x')]).toEqual([0, 5, 10, 10])
  })
})

describe('splittableDimensions', () => {
  const leveled: ExploreRecordType = {
    ...expenses,
    measures: [
      { key: 'count', agg: 'count', label: 'Records', format: 'number' },
      { key: 'sum:amount', agg: 'sum', field: 'amount', label: 'Total amount', format: 'currency', level: 'header' },
      { key: 'sum:lines.amount', agg: 'sum', field: 'lines.amount', label: 'Line amount', format: 'currency', level: 'line' },
    ],
    dimensions: [
      { path: 'category', label: 'Category', kind: 'Select', hops: 0, level: 'header' },
      { path: 'lines.product', label: 'Product', kind: 'Link', hops: 0, level: 'line' },
    ],
  }

  it.each([
    { name: 'a header measure is not split by a line dimension', measure: 'sum:amount', want: ['category'] },
    { name: 'a measure with no level splits by every dimension', measure: 'count', want: ['category', 'lines.product'] },
    { name: 'an unknown measure keeps every dimension', measure: 'missing', want: ['category', 'lines.product'] },
  ])('$name', ({ measure, want }) => {
    expect(splittableDimensions(leveled, measure).map((dimension) => dimension.path)).toEqual(want)
  })
})

describe('unitOfResult', () => {
  const result = (formats?: Record<string, string>) => ({ kind: 'data', result: { metrics: ['m1'], dimensions: [], rows: [], formats } })

  it.each([
    { name: 'the Engine format says currency', state: result({ m1: 'currency' }), measure: 'count', want: 'money' },
    { name: 'the Engine format says percent', state: result({ m1: 'percent' }), measure: 'sum:amount', want: 'count' },
    { name: 'no Engine format falls back to the measure', state: result(), measure: 'sum:amount', want: 'money' },
    { name: 'a state with no result falls back to the measure', state: { kind: 'error' }, measure: 'count', want: 'count' },
  ])('$name', ({ state, measure, want }) => {
    expect(unitOfResult(state, expenses, { ...base, measure })).toBe(want)
  })
})

describe('measure order', () => {
  const measure = (key: string, agg: string, format?: string) => ({ key, agg, label: key, format }) as Parameters<typeof orderedMeasures>[0][number]
  it('lists currency first, then counts, then other numbers, each in field order', () => {
    const order = orderedMeasures([
      measure('rate', 'sum', 'number'),
      measure('count', 'count', 'number'),
      measure('total', 'sum', 'currency'),
      measure('tax', 'sum', 'currency'),
      measure('quantity', 'sum', 'number'),
    ]).map((item) => item.key)
    expect(order).toEqual(['total', 'tax', 'count', 'rate', 'quantity'])
  })

  it('defaults to the first in that order, so a Float field first does not become the measure', () => {
    const record = { record_type: 'Sale', label: 'Sale', time_field: 'occurred_at', dimensions: [], measures: [measure('exchange_rate', 'sum', 'number'), measure('count', 'count', 'number'), measure('total', 'sum', 'currency')] } as ExploreRecordType
    expect(defaultMeasure(record)).toBe('total')
  })

  it('with no currency measure the first count is the default', () => {
    const record = { record_type: 'Stock', label: 'Stock', time_field: 'created', dimensions: [], measures: [measure('rate', 'sum', 'number'), measure('count', 'count', 'number')] } as ExploreRecordType
    expect(defaultMeasure(record)).toBe('count')
  })
})
