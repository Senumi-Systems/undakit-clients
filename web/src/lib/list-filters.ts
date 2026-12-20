import type { Field } from '@/types/undakit'
import type { PageManifest } from '@/manifest/schema/page'

// Filter builder state for one record list. Rules are kept per DocType for the
// session (ui-store). Rules become [field, operator, value] tuples for the list
// API's `filters` parameter. The API has no OR, so "any" is matched on the page.

export type FilterKind = 'text' | 'num' | 'choice' | 'date' | 'link'
export type FilterMatch = 'all' | 'any'
export type ServerFilter = [string, string, unknown]

export interface FilterRule {
  field: string
  kind: FilterKind
  op: string
  /** A text, number or day count, or the picked choices for a choice field. */
  value: string | string[]
  /** Currency fields show their amounts as money. */
  money?: boolean
}

export interface FilterState {
  match: FilterMatch
  rules: FilterRule[]
}

export const NO_FILTERS: FilterState = { match: 'all', rules: [] }

const KIND_BY_FIELDTYPE: Partial<Record<Field['fieldtype'], FilterKind>> = {
  Data: 'text', Link: 'link', Select: 'choice',
  Int: 'num', Float: 'num', Currency: 'num', Percent: 'num',
  Date: 'date', Datetime: 'date',
}

const OPERATORS: Record<FilterKind, Array<[op: string, label: string]>> = {
  text: [['has', 'contains'], ['is', 'is exactly'], ['empty', 'is empty']],
  num: [['gt', 'is more than'], ['lt', 'is less than'], ['eq', 'is']],
  choice: [['any', 'is any of'], ['none', 'is none of']],
  date: [['within', 'in the last'], ['before', 'is before'], ['on_or_after', 'is on or after'], ['on_or_before', 'is on or before']],
  link: [['is', 'is']],
}

/** The fieldtypes the filter builder offers, or undefined for a field it cannot filter. */
export function filterKindOf(field: Pick<Field, 'fieldtype'>): FilterKind | undefined {
  return KIND_BY_FIELDTYPE[field.fieldtype]
}

export function filterOperators(kind: FilterKind): Array<{ value: string; label: string }> {
  return OPERATORS[kind].map(([value, label]) => ({ value, label }))
}

/** A new rule on a field, with that field's first condition and no value. */
export function newFilterRule(field: Pick<Field, 'fieldname' | 'fieldtype'>): FilterRule | undefined {
  const kind = filterKindOf(field)
  if (!kind) return undefined
  return { field: field.fieldname, kind, op: OPERATORS[kind][0][0], value: kind === 'choice' ? [] : '', money: field.fieldtype === 'Currency' || undefined }
}

const NUMBER_PATTERN = /^\d[\d,]*(\.\d+)?$/

export function filterRuleIsValid(rule: FilterRule): boolean {
  if (rule.op === 'empty') return true
  if (rule.kind === 'choice') return Array.isArray(rule.value) && rule.value.length > 0
  const text = typeof rule.value === 'string' ? rule.value.trim() : ''
  if (rule.kind === 'num' || rule.op === 'within') return NUMBER_PATTERN.test(text)
  return text.length > 0
}

/** The reason a rule needs a value; empty when it is valid. */
export function filterRuleError(rule: FilterRule): string {
  if (filterRuleIsValid(rule)) return ''
  if (rule.kind === 'num') return 'Enter an amount, like 1,000.'
  return rule.op === 'within' ? 'Enter a number of days.' : 'Enter a value.'
}

/** The empty-box hint for a rule's value; money names its currency. */
export function filterValuePlaceholder(rule: FilterRule, currency = ''): string {
  if (rule.kind === 'num') return rule.money && currency ? `Amount in ${currency}` : 'Amount'
  if (rule.op === 'within') return 'Days, like 30'
  return 'Type a value'
}

/** Only rules with a complete value narrow the list. */
export function activeFilterRules(state: FilterState): FilterRule[] {
  return state.rules.filter(filterRuleIsValid)
}

function daysAgoIso(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toISOString().slice(0, 10)
}

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&')
}

/** One rule as a list API filter tuple. Operators are the ones the Engine accepts. */
export function ruleToServerFilter(rule: FilterRule): ServerFilter {
  const text = typeof rule.value === 'string' ? rule.value.trim() : ''
  const number = Number(text.replace(/,/g, ''))
  switch (rule.op) {
    case 'has': return [rule.field, 'like', `%${escapeLike(text)}%`]
    case 'is': return [rule.field, '=', text]
    case 'empty': return [rule.field, '=', '']
    case 'gt': return [rule.field, '>', number]
    case 'lt': return [rule.field, '<', number]
    case 'eq': return [rule.field, '=', number]
    case 'any': return [rule.field, 'in', rule.value]
    case 'none': return [rule.field, 'not in', rule.value]
    case 'within': return [rule.field, '>=', daysAgoIso(number)]
    case 'on_or_after': return [rule.field, '>=', text]
    case 'on_or_before': return [rule.field, '<=', text]
    default: return [rule.field, '<', text]
  }
}

/** Filter tuples for the list request. "any" is matched on the page instead, so it sends none. */
export function serverFilters(state: FilterState): ServerFilter[] {
  if (state.match === 'any') return []
  return activeFilterRules(state).map(ruleToServerFilter)
}

/** Applies a filter state to every list resource of its DocType, after any saved view filters. */
export function applyListFilters(manifest: PageManifest, doctype: string, state: FilterState | undefined): PageManifest {
  const filters = state ? serverFilters(state) : []
  // A saved filter that is not a list is left as it is; the list then shows the saved view unchanged.
  const takesFilters = (resource: PageManifest['spec']['resources'][number]) => resource.query === 'document.list'
    && resource.params.doctype === doctype
    && (resource.params.filters === undefined || Array.isArray(resource.params.filters))
  if (filters.length === 0 || !manifest.spec.resources.some(takesFilters)) return manifest
  return {
    ...manifest,
    spec: {
      ...manifest.spec,
      resources: manifest.spec.resources.map((resource) => {
        if (!takesFilters(resource)) return resource
        const saved = resource.params.filters as ServerFilter[] | undefined
        return { ...resource, params: { ...resource.params, filters: [...(saved ?? []), ...filters] } }
      }),
    },
  }
}

function tupleMatchesRow(row: Record<string, unknown>, [field, op, expected]: ServerFilter): boolean {
  const cell = row[field]
  const cellText = String(cell ?? '').toLowerCase()
  const numeric = typeof expected === 'number'
  switch (op) {
    case '=': return numeric ? Number(cell) === expected : cellText === String(expected).toLowerCase()
    case '>': return numeric ? Number(cell) > expected : String(cell ?? '') > String(expected)
    case '<': return numeric ? Number(cell) < expected : String(cell ?? '') < String(expected)
    case '>=': return String(cell ?? '') >= String(expected)
    case 'like': return cellText.includes(String(expected).replace(/^%|%$/g, '').replace(/\\([\\%_])/g, '$1').toLowerCase())
    case 'in': return Array.isArray(expected) && expected.includes(String(cell ?? ''))
    case 'not in': return Array.isArray(expected) && !expected.includes(String(cell ?? ''))
    default: return String(cell ?? '') < String(expected)
  }
}

/** Page-side match for "any": a row shows when one of its rules holds. */
export function rowMatchesAnyFilter(row: Record<string, unknown>, filters: ServerFilter[]): boolean {
  return filters.length === 0 || filters.some((filter) => tupleMatchesRow(row, filter))
}
