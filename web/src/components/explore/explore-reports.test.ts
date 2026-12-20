import { describe, expect, it } from 'vitest'
import type { ExploreRecordType, SavedReport } from '@/lib/api/explore'
import { questionForSearch, type Question } from './explore-model'
import { brokenDate, brokenSentence, insightsSearchOf, measureKeyOf, pickerSubLine, questionOfSaved, sameQuestion, savedEntries, savedQuestionOf, suggestedName } from './explore-reports'

const TODAY = '2026-11-21'

const question: Question = {
  recordType: 'Expense',
  measure: 'total',
  by: 'category',
  grain: 'range',
  view: 'bar',
  top: 10,
  filters: [{ field: 'paid_from', value: 'M-Pesa', label: 'M-Pesa', fieldLabel: 'Paid from' }],
  compare: false,
  choice: 'last_3_months',
  from: '2026-09-01',
  to: '2026-11-21',
}

const record: ExploreRecordType = {
  record_type: 'Expense',
  label: 'Expense',
  time_field: 'date',
  measures: [{ key: 'total', agg: 'sum', field: 'amount', label: 'Total amount' }],
  dimensions: [{ path: 'paid_from', label: 'Paid from', kind: 'Select', hops: 0 }],
}

function report(overrides: Partial<SavedReport>): SavedReport {
  return {
    id: 'r1',
    name: 'Expenses by category',
    visibility: 'shop',
    owner: 'asena',
    question: {},
    record_types: ['Expense'],
    modified: '2026-11-20T10:00:00Z',
    ...overrides,
  }
}

describe('savedQuestionOf', () => {
  it.each([
    ['a preset is saved by name, without dates', { ...question }, { period: 'last_3_months', from: undefined, to: undefined }],
    ['a custom range keeps its dates', { ...question, choice: 'custom' as const }, { period: 'custom', from: '2026-09-01', to: '2026-11-21' }],
  ])('%s', (_, input, want) => {
    const saved = savedQuestionOf(input)
    expect(saved.period).toBe(want.period)
    expect(saved.from).toBe(want.from)
    expect(saved.to).toBe(want.to)
    expect(saved.by).toEqual(['category'])
    expect(saved.filters).toEqual([{ field: 'paid_from', op: '=', value: 'M-Pesa' }])
  })

  it('sends compare only when it is on', () => {
    expect(savedQuestionOf(question).compare).toBeUndefined()
    expect(savedQuestionOf({ ...question, compare: true }).compare).toBe('previous_period')
  })
})

describe('questionOfSaved', () => {
  it('reopens a preset from today and reads the stored split', () => {
    const opened = questionOfSaved(report({ question: { record_type: 'Expense', measure: 'total', period: 'last_month', by: ['category'], view: 'table', top: 5, compare: 'previous_period' } }), record, TODAY)
    expect(opened.choice).toBe('last_month')
    expect(opened.from).toBe('2026-10-01')
    expect(opened.to).toBe('2026-10-31')
    expect(opened.by).toBe('category')
    expect(opened.view).toBe('table')
    expect(opened.top).toBe(5)
    expect(opened.compare).toBe(true)
  })

  it('labels a filter with its field label and falls back for unknown periods and views', () => {
    const opened = questionOfSaved(report({ question: { record_type: 'Expense', period: 'someday', view: 'pie', filters: [{ field: 'paid_from', op: '=', value: 'Bank' }] } }), record, TODAY)
    expect(opened.choice).toBe('custom')
    expect(opened.view).toBe('bar')
    expect(opened.filters).toEqual([{ field: 'paid_from', value: 'Bank', label: 'Bank', fieldLabel: 'Paid from' }])
  })
})

describe('sameQuestion', () => {
  it('is true for the question a report stores and false once a setting moves', () => {
    const stored = questionOfSaved(report({ question: { record_type: 'Expense', measure: 'total', period: 'last_3_months', by: ['category'], view: 'bar', top: 10 } }), record, TODAY)
    expect(sameQuestion(stored, stored)).toBe(true)
    expect(sameQuestion(stored, { ...stored, by: 'paid_from' })).toBe(false)
  })
})

describe('suggestedName', () => {
  it.each([
    ['a split and a preset', question, 'Expenses by category, last 3 months'],
    ['no split and a custom range', { ...question, by: '', choice: 'custom' as const }, 'Expenses'],
  ])('%s', (_, input, want) => {
    expect(suggestedName(input, record)).toBe(want)
  })
})

describe('pickerSubLine', () => {
  it.each([
    ['own shop report', report({ owner: 'asena' }), 'asena', 'You · Expenses'],
    ['someone else’s report, name not in the contract', report({ owner: 'wanjiru' }), 'asena', 'Expenses'],
    ['own private report', report({ visibility: 'private' }), 'asena', 'You · Expenses · only you'],
  ])('%s', (_, input, me, want) => {
    expect(pickerSubLine(input, me, 'Expenses')).toBe(want)
  })
})

describe('savedEntries', () => {
  it('sorts by name, marks broken reports and carries the open search', () => {
    const entries = savedEntries([
      report({ id: 'b', name: 'Stock moves', broken: { kind: 'missing_field', record_type: 'Expense', field: 'reason', label: 'Reason' }, broken_at: '2026-11-18T12:00:00Z', question: { record_type: 'Expense' } }),
      report({ id: 'a', name: 'Expenses by category', question: { record_type: 'Expense', period: 'today' } }),
    ], 'asena', [record], TODAY)
    expect(entries.map((entry) => entry.id)).toEqual(['a', 'b'])
    expect(entries[1]?.needsFixing).toBe(true)
    expect(entries[0]?.needsFixing).toBe(false)
    expect(entries[0]?.search.report).toBe('a')
    expect(entries[0]?.search.range).toBe('today')
  })
})

describe('brokenDate', () => {
  it.each([
    ['a broken report', '2026-11-18T12:00:00Z', '18 Nov'],
    ['no break time', undefined, undefined],
  ])('%s', (_, at, want) => {
    expect(brokenDate(report({ broken_at: at }))).toBe(want)
  })
})

describe('brokenSentence', () => {
  const stock: ExploreRecordType = { ...record, record_type: 'Stock Move', label: 'Stock move' }

  it.each([
    { name: 'a removed field names the field and the record type label', broken: { kind: 'missing_field', record_type: 'Stock Move', field: 'reason', label: 'Reason' }, records: [stock], want: 'Reason was removed from Stock moves' },
    { name: 'a missing record type with no catalog label keeps its key', broken: { kind: 'missing_field', record_type: 'Gone', field: 'reason', label: 'Reason' }, records: [stock], want: 'Reason was removed from Gone' },
    { name: 'another kind keeps the Engine label', broken: { kind: 'invalid_question', label: 'measure is not offered' }, records: [stock], want: 'measure is not offered' },
  ])('$name', ({ broken, records, want }) => {
    expect(brokenSentence(report({ broken }), records)).toBe(want)
  })
})

describe('pickerSubLine owner name', () => {
  it('shows the owner name for someone else’s report', () => {
    expect(pickerSubLine(report({ owner: 'wanjiru', owner_name: 'Wanjiru K.', visibility: 'shop' }), 'asena', 'Expenses')).toBe('Wanjiru K. · Expenses')
  })
})

describe('measureKeyOf', () => {
  it.each([
    { agg: 'count', field: undefined, want: 'count' },
    { agg: 'sum', field: 'amount', want: 'sum:amount' },
    { agg: 'count_distinct', field: 'customer', want: 'distinct:customer' },
    { agg: 'median', field: 'amount', want: '' },
  ])('$agg reads as $want', ({ agg, field, want }) => {
    expect(measureKeyOf({ record_type: 'sale', agg, field })).toBe(want)
  })
})

describe('insightsSearchOf', () => {
  it('opens an ad-hoc question as the record type, measure and filters Explore reads', () => {
    const search = insightsSearchOf({
      ad_hoc: { record_type: 'sale', agg: 'sum', field: 'amount', filters: [{ field: 'status', op: '=', value: 'paid' }] },
      by: ['channel'], grain: 'day', period: 'last_7_days', compare: 'previous_period', top: 5,
    }, TODAY)
    expect(search).toMatchObject({ rt: 'sale', m: 'sum:amount', by: 'channel', grain: 'day', range: 'last_7_days', cmp: '1', top: '5' })
    expect(JSON.parse(search.f)).toEqual([expect.objectContaining({ field: 'status', value: 'paid' })])
  })

  it('opens a question that names a record type and measure as a report does', () => {
    const search = insightsSearchOf({ record_type: 'sale', measure: 'count', period: 'today' }, TODAY)
    expect(search).toMatchObject({ rt: 'sale', m: 'count', range: 'today' })
  })
})

describe('an Ask Assistant question opened in Explore', () => {
  const sale: ExploreRecordType = {
    record_type: 'sale',
    label: 'Sale',
    time_field: 'date',
    measures: [{ key: 'count', agg: 'count', label: 'Sales' }],
    dimensions: [{ path: 'supplier.town', label: 'Town', group: 'Supplier', kind: 'text', hops: 1 }],
  }

  it('shows the filter chip with the catalog label, not the field path', () => {
    const search = insightsSearchOf({ ad_hoc: { record_type: 'sale', agg: 'count', filters: [{ field: 'supplier.town', op: '=', value: 'Nairobi' }] } }, TODAY)
    const { question, record } = questionForSearch(search, TODAY, [sale])
    expect(record?.record_type).toBe('sale')
    expect(question.filters).toEqual([expect.objectContaining({ field: 'supplier.town', label: 'Nairobi', fieldLabel: 'Supplier Town' })])
  })

  it('keeps the path when the catalog does not list the field', () => {
    const search = insightsSearchOf({ ad_hoc: { record_type: 'sale', agg: 'count', filters: [{ field: 'shop.code', op: '=', value: 'A1' }] } }, TODAY)
    const { question } = questionForSearch(search, TODAY, [sale])
    expect(question.filters).toEqual([expect.objectContaining({ field: 'shop.code', fieldLabel: 'shop.code' })])
  })
})
