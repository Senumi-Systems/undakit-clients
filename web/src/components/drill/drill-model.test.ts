import { describe, expect, it } from 'vitest'
import { UndakitApiError } from '@/lib/api/client'
import { DRILL_UNAVAILABLE, listFiltersOf, plainEngineError, rangeTextOf, recordLine, recordWhen, timeIsDateOnly } from './drill-model'

describe('plainEngineError', () => {
  const refused = new UndakitApiError('Net sales is Sales minus Refunds; open one of them to see records.', 'metric.derived_not_drillable', 422)
  it.each([
    { name: 'a plain code shows the Engine message', error: refused, text: 'Net sales is Sales minus Refunds; open one of them to see records.' },
    { name: 'an unknown code shows the fallback', error: new UndakitApiError('constraint failed on tenant_7', 'metric.internal', 500), text: DRILL_UNAVAILABLE },
    { name: 'a plain Error shows the fallback', error: new Error('network down'), text: DRILL_UNAVAILABLE },
  ])('$name', ({ error, text }) => {
    expect(plainEngineError(error, DRILL_UNAVAILABLE)).toBe(text)
  })
})

describe('listFiltersOf', () => {
  it.each([
    { name: 'equal, comparison and list rules map to list rules', filters: [{ field: 'status', op: '=', value: 'Paid' }, { field: 'total', op: '>', value: 10 }], exact: true, rules: [{ field: 'status', kind: 'text', op: 'is', value: 'Paid' }, { field: 'total', kind: 'num', op: 'gt', value: '10' }] },
    { name: 'an operator with no list rule is not converted, so the list would show other records', filters: [{ field: 'posting_date', op: '!=', value: '2026-09-01' }], exact: false, rules: [] },
    { name: 'an exclusive upper instant becomes is before', filters: [{ field: 'creation', op: '<', value: '2026-11-22T21:00:00Z' }], exact: true, rules: [{ field: 'creation', kind: 'date', op: 'before', value: '2026-11-22T21:00:00Z' }] },
    { name: 'a date bound on or after converts exactly', filters: [{ field: 'posting_date', op: '>=', value: '2026-09-01' }], exact: true, rules: [{ field: 'posting_date', kind: 'date', op: 'on_or_after', value: '2026-09-01' }] },
    { name: 'a comparison with text is not exact', filters: [{ field: 'total', op: '>', value: 'ten' }], exact: false, rules: [] },
    { name: 'nothing to filter is exact', filters: [], exact: true, rules: [] },
  ])('$name', ({ filters, exact, rules }) => {
    const result = listFiltersOf(filters)
    expect(result.exact).toBe(exact)
    expect(result.state).toEqual({ match: 'all', rules })
  })
})

describe('row text', () => {
  it.each([
    { from: '2026-09-01', to: '2026-11-21', text: '1 Sep – 21 Nov 2026' },
    { from: '2026-11-21', to: '2026-11-21', text: '21 Nov – 21 Nov 2026' },
  ])('range $from to $to reads "$text"', ({ from, to, text }) => {
    expect(rangeTextOf(from, to)).toBe(text)
  })

  it.each([
    { name: 'Date and Datetime bounds map to on or after and on or before, as given', filters: [{ field: 'posting_date', op: '>=', value: '2026-09-01' }, { field: 'posting_date', op: '<=', value: '2026-11-21' }], rules: [{ field: 'posting_date', kind: 'date', op: 'on_or_after', value: '2026-09-01' }, { field: 'posting_date', kind: 'date', op: 'on_or_before', value: '2026-11-21' }] },
    { name: 'a Datetime bound keeps the instant the Engine sent', filters: [{ field: 'creation', op: '>=', value: '2026-08-31T21:00:00Z' }, { field: 'creation', op: '<', value: '2026-11-22T21:00:00Z' }], rules: [{ field: 'creation', kind: 'date', op: 'on_or_after', value: '2026-08-31T21:00:00Z' }, { field: 'creation', kind: 'date', op: 'before', value: '2026-11-22T21:00:00Z' }] },
  ])('$name', ({ filters, rules }) => {
    const result = listFiltersOf(filters)
    expect(result.state.rules).toEqual(rules)
  })

  it('a bound with no list rule stays unconverted', () => {
    expect(listFiltersOf([{ field: 'creation', op: '!=', value: '2026-11-22T21:00:00Z' }]).exact).toBe(false)
  })
})

describe('time of a record', () => {
  it.each([
    { filters: [{ field: 'posting_date', op: '>=', value: '2026-09-01' }], dateOnly: true },
    { filters: [{ field: 'creation', op: '>=', value: '2026-08-31T21:00:00Z' }], dateOnly: false },
    { filters: [], dateOnly: false },
  ])('Date-only is $dateOnly for bounds $filters', ({ filters, dateOnly }) => {
    expect(timeIsDateOnly(filters)).toBe(dateOnly)
  })

  it.each([
    { at: '2026-11-20T11:12:00Z', zone: 'Africa/Nairobi', dateOnly: false, text: '20 Nov, 14:12' },
    { at: '2026-11-20T11:12:00Z', zone: 'UTC', dateOnly: false, text: '20 Nov, 11:12' },
    { at: '2026-11-20T00:00:00Z', zone: 'Africa/Nairobi', dateOnly: true, text: '20 Nov' },
    { at: '2026-11-20T11:12:00Z', zone: 'Not/AZone', dateOnly: false, text: '2026-11-20T11:12:00Z' },
  ])('$at in $zone (date only $dateOnly) reads "$text"', ({ at, zone, dateOnly, text }) => {
    expect(recordWhen(at, zone, dateOnly)).toBe(text)
  })

  it('a record line joins its number and title; a record without a title is its number', () => {
    expect(recordLine({ name: 'E-0412', title: 'Boda rider, stock run', occurred_at: '', value: '600' })).toBe('E-0412 · Boda rider, stock run')
    expect(recordLine({ name: 'E-0412', title: '', occurred_at: '', value: '600' })).toBe('E-0412')
  })

})
