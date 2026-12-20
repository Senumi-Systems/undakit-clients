// Rules for the drill panel: what a drill asks the Engine, how its filters read as the record list's filters, and the
// text of its rows. Kept out of the component file so it exports only components.
import { format, isValid, parseISO } from 'date-fns'
import type { ValueUnit } from '@/components/ui/bar-chart-model'
import { UndakitApiError } from '@/lib/api/client'
import type { MetricDrillRequest, MetricDrillRecord, MetricFilter } from '@/lib/api/insights'
import type { FilterRule, FilterState } from '@/lib/list-filters'

/** The width of the drill panel and the Made of panel, in px; phones use a bottom sheet. */
export const PANEL_WIDTH = 440

/** The copy for an Engine error the panel cannot explain. Raw Engine messages are not shown unless their code is listed below. */
export const DRILL_UNAVAILABLE = "This number can't be opened yet."

// Engine error codes whose message is plain enough to show as it is.
const PLAIN_ENGINE_ERRORS = new Set(['metric.derived_not_drillable', 'metrics.range_too_large'])

/** The text to show for an error from an Insights call: the Engine's message for a plain code, else the fallback copy. */
export function plainEngineError(error: unknown, fallback: string): string {
  return error instanceof UndakitApiError && PLAIN_ENGINE_ERRORS.has(error.code) ? error.message : fallback
}

/** What the panel opens on: its heading and range, and the drill request behind the number that was picked. */
export interface DrillTarget {
  /** "Transport · expenses": the group, then what it counts. */
  heading: string
  /** "1 Sep – 21 Nov 2026". */
  rangeText: string
  request: MetricDrillRequest
  unit: ValueUnit
  /** The shop's time zone, from the Engine's query meta: record times are shown in it. */
  timeZone: string
}

// Drill filters arrive as Engine filters. The record list's filter state keeps rules by kind, so each
// filter maps to the rule it reads as. Operators with no rule are not converted.
const RULE_BY_OP: Partial<Record<string, { kind: FilterRule['kind']; op: string }>> = {
  '=': { kind: 'text', op: 'is' },
  like: { kind: 'text', op: 'has' },
  in: { kind: 'choice', op: 'any' },
  '>': { kind: 'num', op: 'gt' },
  '<': { kind: 'num', op: 'lt' },
}
// Date bounds: the list's date rules read "on or after", "on or before" and "before" (exclusive), the same days or
// instants as the Engine's. A Datetime's day ends just before the next day, so its upper bound is exclusive.
const DATE_BOUND_BY_OP: Partial<Record<string, string>> = { '>=': 'on_or_after', '<=': 'on_or_before', '<': 'before' }
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

export interface ListFilters {
  state: FilterState
  /** False when a filter has no list rule (a date bound, for one), so the list would show other records. */
  exact: boolean
}

/** The drill's filters as the record list's filter state. */
export function listFiltersOf(filters: readonly MetricFilter[]): ListFilters {
  const rules: FilterRule[] = []
  let exact = true
  for (const filter of filters) {
    const bound = DATE_BOUND_BY_OP[filter.op]
    if (bound !== undefined && typeof filter.value === 'string' && filter.value !== '') {
      rules.push({ field: filter.field, kind: 'date', op: bound, value: filter.value })
      continue
    }
    const mapped = RULE_BY_OP[filter.op]
    // A comparison rule takes a number; a date or text bound has no such rule here.
    if (!mapped || (mapped.kind === 'num' && typeof filter.value !== 'number')) {
      exact = false
      continue
    }
    const value = mapped.kind === 'choice' && Array.isArray(filter.value) ? filter.value.map(scalarText) : scalarText(filter.value)
    rules.push({ field: filter.field, kind: mapped.kind, op: mapped.op, value })
  }
  return { state: { match: 'all', rules }, exact }
}

/** A filter value as the text a list rule holds; anything that is not a scalar is empty. */
function scalarText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : ''
}

/** "1 Sep – 21 Nov 2026" for a range of yyyy-MM-dd days. */
export function rangeTextOf(from: string, to: string): string {
  const start = parseISO(from)
  const end = parseISO(to)
  if (!isValid(start) || !isValid(end)) return `${from} – ${to}`
  return `${format(start, 'd MMM')} – ${format(end, 'd MMM yyyy')}`
}

/** A record's line: "E-0412 · Boda rider, stock run". */
export function recordLine(record: MetricDrillRecord): string {
  return record.title === '' ? record.name : `${record.name} · ${record.title}`
}

/**
 * Whether the record's time field is a Date: the Engine bounds a Date field by its days (yyyy-MM-dd) and a Datetime by
 * instants. A Date has no time of day, so its rows show the day only.
 */
export function timeIsDateOnly(filters: readonly MetricFilter[]): boolean {
  return filters.some((filter) => (filter.op === '>=' || filter.op === '<=') && typeof filter.value === 'string' && DATE_ONLY.test(filter.value))
}

/**
 * A record's time in the shop's time zone: "20 Nov, 14:12", or "20 Nov" for a Date. Days are read in UTC for a Date,
 * which the Engine stores as a day. The text as given when it does not parse.
 */
export function recordWhen(occurredAt: string, timeZone: string, dateOnly: boolean): string {
  const when = new Date(occurredAt)
  if (Number.isNaN(when.getTime())) return occurredAt
  const options: Intl.DateTimeFormatOptions = dateOnly
    ? { day: 'numeric', month: 'short', timeZone: 'UTC' }
    : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone }
  try {
    return new Intl.DateTimeFormat('en-GB', options).format(when)
  } catch {
    // An unknown zone name cannot be shown in the shop's time; the time as given is shown instead.
    return occurredAt
  }
}
