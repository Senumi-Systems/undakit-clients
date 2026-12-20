import { describe, expect, it } from 'vitest'
import type { PageManifest } from '@/manifest/schema/page'
import {
  activeFilterRules, applyListFilters, filterKindOf, filterOperators, filterRuleError, filterRuleIsValid,
  newFilterRule, rowMatchesAnyFilter, ruleToServerFilter, serverFilters, type FilterKind, type FilterRule,
} from './list-filters'

const rule = (overrides: Partial<FilterRule> & Pick<FilterRule, 'kind' | 'op'>): FilterRule => ({ field: 'owes', value: '', ...overrides })

describe('filterKindOf', () => {
  it.each([
    ['Data', 'text'], ['Link', 'link'], ['Select', 'choice'], ['Int', 'num'], ['Float', 'num'],
    ['Currency', 'num'], ['Percent', 'num'], ['Date', 'date'], ['Datetime', 'date'],
  ])('%s is a %s filter field', (fieldtype, kind) => {
    expect(filterKindOf({ fieldtype: fieldtype as never })).toBe(kind)
  })

  it.each(['Check', 'Table', 'Attach', 'Text'])('%s cannot be filtered in the builder', (fieldtype) => {
    expect(filterKindOf({ fieldtype: fieldtype as never })).toBeUndefined()
  })
})

describe('operator labels per kind', () => {
  it.each<[FilterKind, string[]]>([
    ['text', ['contains', 'is exactly', 'is empty']],
    ['num', ['is more than', 'is less than', 'is']],
    ['choice', ['is any of', 'is none of']],
    ['date', ['in the last', 'is before', 'is on or after', 'is on or before']],
    ['link', ['is']],
  ])('%s offers %j', (kind, labels) => {
    expect(filterOperators(kind).map((option) => option.label)).toEqual(labels)
  })
})

describe('newFilterRule', () => {
  it.each([
    { name: 'text starts with contains and no value', field: { fieldname: 'name', fieldtype: 'Data' as const }, kind: 'text', op: 'has', value: '' },
    { name: 'a choice field starts with an empty pick list', field: { fieldname: 'group', fieldtype: 'Select' as const }, kind: 'choice', op: 'any', value: [] },
    { name: 'a currency field is money', field: { fieldname: 'owes', fieldtype: 'Currency' as const }, kind: 'num', op: 'gt', value: '', money: true },
  ])('$name', ({ field, kind, op, value, money }) => {
    expect(newFilterRule(field)).toEqual({ field: field.fieldname, kind, op, value, money: money ?? undefined })
  })

  it('returns nothing for a field the builder cannot filter', () => {
    expect(newFilterRule({ fieldname: 'ok', fieldtype: 'Check' })).toBeUndefined()
  })
})

describe('filterRuleIsValid and filterRuleError', () => {
  it.each<[string, FilterRule, boolean, string]>([
    ['empty needs no value', rule({ kind: 'text', op: 'empty' }), true, ''],
    ['text needs a value', rule({ kind: 'text', op: 'has', value: '  ' }), false, 'Enter a value.'],
    ['number needs digits', rule({ kind: 'num', op: 'gt', value: 'abc' }), false, 'Enter an amount, like 1,000.'],
    ['number with commas is valid', rule({ kind: 'num', op: 'gt', value: '1,000.50' }), true, ''],
    ['days must be whole digits', rule({ kind: 'date', op: 'within', value: '7x' }), false, 'Enter a number of days.'],
    ['a link needs a record picked', rule({ kind: 'link', op: 'is', value: '' }), false, 'Enter a value.'],
    ['a link with a record is valid', rule({ kind: 'link', op: 'is', value: 'CUST-0001' }), true, ''],
    ['date before takes a date text', rule({ kind: 'date', op: 'before', value: '2026-11-01' }), true, ''],
    ['choice needs a pick', rule({ kind: 'choice', op: 'any', value: [] }), false, 'Enter a value.'],
    ['choice with a pick is valid', rule({ kind: 'choice', op: 'none', value: ['Staff'] }), true, ''],
  ])('%s', (_name, input, valid, error) => {
    expect(filterRuleIsValid(input)).toBe(valid)
    expect(filterRuleError(input)).toBe(error)
  })

  it('keeps only complete rules as active', () => {
    const complete = rule({ kind: 'num', op: 'gt', value: '1000' })
    const blank = rule({ kind: 'num', op: 'gt', value: '' })
    expect(activeFilterRules({ match: 'all', rules: [complete, blank] })).toEqual([complete])
  })
})

describe('ruleToServerFilter', () => {
  it.each<[string, FilterRule, unknown[]]>([
    ['contains becomes a like with wildcards', rule({ kind: 'text', op: 'has', value: 'Wan' }), ['owes', 'like', '%Wan%']],
    ['like escapes wildcard characters in the text', rule({ kind: 'text', op: 'has', value: '50%_off' }), ['owes', 'like', '%50\\%\\_off%']],
    ['is exactly becomes equals', rule({ kind: 'text', op: 'is', value: 'Retail' }), ['owes', '=', 'Retail']],
    ['empty becomes equals the empty text', rule({ kind: 'text', op: 'empty' }), ['owes', '=', '']],
    ['is more than becomes greater than with the number', rule({ kind: 'num', op: 'gt', value: '1,000' }), ['owes', '>', 1000]],
    ['is less than becomes less than', rule({ kind: 'num', op: 'lt', value: '50' }), ['owes', '<', 50]],
    ['is becomes equals a number', rule({ kind: 'num', op: 'eq', value: '3' }), ['owes', '=', 3]],
    ['is any of becomes in with the picks', rule({ kind: 'choice', op: 'any', value: ['Retail', 'Wholesale'] }), ['owes', 'in', ['Retail', 'Wholesale']]],
    ['is none of becomes not in', rule({ kind: 'choice', op: 'none', value: ['Staff'] }), ['owes', 'not in', ['Staff']]],
    ['is before becomes less than the date', rule({ kind: 'date', op: 'before', value: '2026-11-01' }), ['owes', '<', '2026-11-01']],
    ['is on or after becomes at least the date', rule({ kind: 'date', op: 'on_or_after', value: '2026-09-01' }), ['owes', '>=', '2026-09-01']],
    ['is on or before becomes at most the instant', rule({ kind: 'date', op: 'on_or_before', value: '2026-11-21 21:00:00' }), ['owes', '<=', '2026-11-21 21:00:00']],
    ['a link is equals the record name', rule({ kind: 'link', op: 'is', value: 'CUST-0001' }), ['owes', '=', 'CUST-0001']],
  ])('%s', (_name, input, expected) => {
    expect(ruleToServerFilter(input)).toEqual(expected)
  })

  it('in the last N days becomes on or after a date N days back', () => {
    const [field, op, value] = ruleToServerFilter(rule({ kind: 'date', op: 'within', value: '7' }))
    const expected = new Date()
    expected.setDate(expected.getDate() - 7)
    expect([field, op]).toEqual(['owes', '>='])
    expect(value).toBe(expected.toISOString().slice(0, 10))
  })
})

describe('serverFilters and applyListFilters', () => {
  const gt = rule({ kind: 'num', op: 'gt', value: '1000' })
  const blank = rule({ kind: 'num', op: 'gt', value: '' })

  it.each([
    ['all sends every complete rule and skips blank ones', { match: 'all' as const, rules: [gt, blank] }, [['owes', '>', 1000]]],
    ['any sends nothing, it is matched on the page', { match: 'any' as const, rules: [gt] }, []],
    ['no rules sends nothing', { match: 'all' as const, rules: [] }, []],
  ])('%s', (_name, state, expected) => {
    expect(serverFilters(state)).toEqual(expected)
  })

  const manifest = (filters: unknown, doctype = 'Customer'): PageManifest => ({
    spec: {
      resources: [{ id: 'primary', query: 'document.list', params: { doctype, limit: 50, ...(filters === undefined ? {} : { filters }) } }],
    },
  } as unknown as PageManifest)

  it('appends rule filters after the saved view filters on the DocType list', () => {
    const next = applyListFilters(manifest([['group', '=', 'Retail']]), 'Customer', { match: 'all', rules: [gt] })
    expect(next.spec.resources[0].params.filters).toEqual([['group', '=', 'Retail'], ['owes', '>', 1000]])
  })

  it('leaves the manifest alone with no active rules', () => {
    const base = manifest(undefined)
    expect(applyListFilters(base, 'Customer', { match: 'all', rules: [blank] })).toBe(base)
    expect(applyListFilters(base, 'Customer', undefined)).toBe(base)
  })

  it('does not touch lists of another DocType', () => {
    const base = manifest(undefined, 'Sale')
    expect(applyListFilters(base, 'Customer', { match: 'all', rules: [gt] })).toBe(base)
  })

  it('does not replace a saved filter that is not a list', () => {
    const base = manifest('group = Retail')
    expect(applyListFilters(base, 'Customer', { match: 'all', rules: [gt] })).toBe(base)
  })
})

describe('rowMatchesAnyFilter', () => {
  const row = { owes: 2728, group: 'Retail', name: 'Grace Wanjiku' }

  it.each([
    ['a number over the limit', [['owes', '>', 1000]], true],
    ['a choice in the picks', [['group', 'in', ['Wholesale', 'Retail']]], true],
    ['a choice outside the picks', [['group', 'not in', ['Retail']]], false],
    ['text containing the word, ignoring case', [['name', 'like', '%wanj%']], true],
    ['one of several rules holding is enough', [['owes', '<', 10], ['group', '=', 'Retail']], true],
    ['no rules shows the row', [], true],
  ])('%s', (_name, filters, expected) => {
    expect(rowMatchesAnyFilter(row, filters as never)).toBe(expected)
  })
})
