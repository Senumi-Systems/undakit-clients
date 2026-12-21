// Rules for Explore: the question held in the URL, the request it makes, the bars, line and table it draws, and its CSV.
// Kept out of the component files so they export only components.
import { differenceInCalendarMonths, format, isValid, parseISO } from 'date-fns'
import type { MetricFilter } from '@/lib/api/insights'
import type { ExploreDimension, ExploreFilter, ExploreMeasure, ExploreQueryRequest, ExploreRecordType, ExploreResult, ExploreRow, ExploreValue } from '@/lib/api/explore'
import { customRangeError, spanDays, type RangeError } from '@/components/ui/date-range-model'
import { bucketSpan } from './explore-period'
import { axisTop, type ValueUnit } from '@/components/ui/bar-chart-model'
import { kpiChangeLine } from '@/components/ui/kpi-model'
import { changePercent, defaultDateRange, defaultRangeName, OTHER_GROUP, type RangeChoice } from '@/components/insights/insights-model'
import { rangeTextOf, type DrillTarget } from '@/components/drill/drill-model'

export type Grain = 'range' | 'day' | 'week' | 'month'
export type View = 'bar' | 'line' | 'table'
export type TopCount = 0 | 5 | 10

/** The Engine's limits per grain, in the design's words: 366 days, 157 weeks, 120 months. */
const LIMITS = { day: 366, week: 157, month: 120 } as const
export const GROUP_CHOICES: readonly { value: TopCount; label: string }[] = [
  { value: 0, label: 'Show all' },
  { value: 5, label: 'Top 5, rest in Other' },
  { value: 10, label: 'Top 10, rest in Other' },
]
const CHOICES: readonly RangeChoice[] = ['today', 'last_7_days', 'last_30_days', 'last_3_months', 'this_month', 'last_month', 'custom']
const GRAINS: readonly Grain[] = ['range', 'day', 'week', 'month']
const VIEWS: readonly View[] = ['bar', 'line', 'table']
const TOP_COUNTS: Record<string, TopCount> = { '0': 0, '5': 5, '10': 10 }

/** One filter the question holds: field equals a value. value is the group value the Engine returned; label is its text. */
export interface FilterRule {
  field: string
  value: string
  label: string
  fieldLabel: string
}

/** The whole question. The URL holds it, so a link reopens the same report. */
export interface Question {
  recordType: string
  measure: string
  /** A dimension path; empty means no split, one total. */
  by: string
  grain: Grain
  view: View
  top: TopCount
  filters: FilterRule[]
  compare: boolean
  choice: RangeChoice
  from: string
  to: string
}

export type SearchParams = Record<string, string>

/** The question from the URL's search parameters. Anything unknown or missing takes its default. */
export function questionFrom(raw: Record<string, unknown>, today: string): Question {
  // Explore opens on the last three months; the dashboards open on today.
  const choice = CHOICES.find((name) => name === raw.range) ?? 'last_3_months'
  const preset = defaultDateRange(defaultRangeName(choice === 'custom' ? '' : choice), today)
  const from = dateText(raw.from) ?? preset.from
  const to = dateText(raw.to) ?? preset.to
  const grain = GRAINS.find((name) => name === raw.grain) ?? 'month'
  const view = VIEWS.find((name) => name === raw.view) ?? 'line'
  return {
    recordType: textOf(raw.rt),
    measure: textOf(raw.m),
    by: textOf(raw.by),
    grain,
    view,
    top: topOf(textOf(raw.top)),
    filters: filtersFrom(raw.f),
    compare: textOf(raw.cmp) === '1',
    choice,
    from,
    to,
  }
}

/** The route's search as a plain record; anything that is not an object reads as no parameters. */
export function searchRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
}

/** The search parameters the Explore route keeps: only the known ones, as text. The router validates the URL with it. */
export function exploreSearchParams(raw: Record<string, unknown>): SearchParams {
  const out: SearchParams = {}
  for (const key of SEARCH_KEYS) {
    const value = textOf(raw[key])
    if (value !== '') out[key] = value
  }
  return out
}

const SEARCH_KEYS = ['rt', 'm', 'by', 'grain', 'view', 'top', 'f', 'from', 'to', 'range', 'cmp', 'find', 'report'] as const

/** The search parameters that hold a question. Defaults are left out so the URL stays short. */
export function searchFor(question: Question): SearchParams {
  const out: SearchParams = {
    range: question.choice,
    from: question.from,
    to: question.to,
    grain: question.grain,
    view: question.view,
    top: String(question.top),
  }
  if (question.recordType) out.rt = question.recordType
  if (question.measure) out.m = question.measure
  if (question.by) out.by = question.by
  if (question.filters.length > 0) out.f = JSON.stringify(question.filters)
  if (question.compare) out.cmp = '1'
  return out
}

// The router reads URL values as JSON, so a number, a boolean or a list can arrive where text was written.
function textOf(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (typeof value === 'object' && value !== null) return JSON.stringify(value)
  return ''
}

function dateText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  return isValid(parseISO(value)) && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null
}

function filtersFrom(value: unknown): FilterRule[] {
  try {
    const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((item: unknown) => {
      if (typeof item !== 'object' || item === null) return []
      const rule = item as Record<string, unknown>
      if (typeof rule.field !== 'string' || typeof rule.value !== 'string') return []
      return [{ field: rule.field, value: rule.value, label: textOf(rule.label), fieldLabel: textOf(rule.fieldLabel) }]
    })
  } catch {
    return []
  }
}

/** The Groups value a select holds as a top count; anything unknown is Top 10. */
export function topOf(value: string): TopCount {
  return TOP_COUNTS[value] ?? 10
}

// Currency first, then counts, then other numbers. Only the measure's format and aggregation decide; the field's name never does.
function measureRank(measure: ExploreMeasure): number {
  if (measure.format === 'currency') return 0
  return measure.agg === 'count' ? 1 : 2
}

/** The measures in the order the picker lists them and the default takes the first of: currency, then counts, then the rest. Each group keeps the record's field order. */
export function orderedMeasures(measures: readonly ExploreMeasure[]): ExploreMeasure[] {
  return measures
    .map((measure, index) => ({ measure, index, rank: measureRank(measure) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((item) => item.measure)
}

/** The first measure in order: a currency total when the record has one, else its first count, else its first number. */
export function defaultMeasure(record: ExploreRecordType): string {
  return orderedMeasures(record.measures)[0]?.key ?? ''
}

export function measureOf(record: ExploreRecordType, key: string): ExploreMeasure | undefined {
  return record.measures.find((measure) => measure.key === key)
}

/** A record type named in plain words: "Expenses", "Sales". Catalog labels are singular. */
export function recordNoun(record: ExploreRecordType | undefined): string {
  const label = (record?.label ?? 'records').toLowerCase()
  return label.endsWith('s') ? label : `${label}s`
}

/** The By button's text: "Nothing, one total", "Category", "Supplier › Town". */
export function byText(record: ExploreRecordType | undefined, path: string): string {
  if (path === '') return 'Nothing, one total'
  const dimension = record?.dimensions.find((item) => item.path === path)
  if (!dimension) return path
  return dimensionName(dimension)
}

function dimensionName(dimension: ExploreDimension): string {
  return dimension.group ? `${dimension.group} ${dimension.label}` : dimension.label
}

/**
 * The filter chips' field names from the catalog. A question read from a URL, or opened from an Ask Assistant card, carries
 * the raw field path; the catalog label is what the person sees. A path the catalog does not list keeps what it had.
 */
export function withCatalogLabels(question: Question, record: ExploreRecordType | undefined): Question {
  if (!record) return question
  const filters = question.filters.map((rule) => {
    const dimension = record.dimensions.find((item) => item.path === rule.field)
    return dimension ? { ...rule, fieldLabel: dimensionName(dimension) } : rule
  })
  return { ...question, filters }
}

/** The question a URL search holds, with the record it names. The picker's search words pick a record type once, when none is chosen. */
export function questionForSearch(raw: Record<string, unknown>, today: string, records: readonly ExploreRecordType[]): { question: Question; record: ExploreRecordType | undefined } {
  const parsed = questionFrom(raw, today)
  const found = parsed.recordType === '' ? recordMatching(typeof raw.find === 'string' ? raw.find : '', records) : undefined
  const chosen = found ? chooseRecord(parsed, found) : parsed
  const record = records.find((item) => item.record_type === chosen.recordType)
  return { question: withCatalogLabels(chosen, record), record }
}

/** Plain words for a split: "product category" for Product › Category. */
export function byWords(record: ExploreRecordType | undefined, path: string): string {
  return byText(record, path).replace(/ ›/g, '').toLowerCase()
}

/** Dimensions a question can split by: the record's own fields, then linked fields grouped by their link. */
export function groupedDimensions(dimensions: readonly ExploreDimension[]): { name: string; dimensions: ExploreDimension[] }[] {
  const groups: { name: string; dimensions: ExploreDimension[] }[] = []
  for (const dimension of dimensions) {
    const name = dimension.group ?? ''
    const group = groups.find((item) => item.name === name)
    if (group) group.dimensions.push(dimension)
    else groups.push({ name, dimensions: [dimension] })
  }
  return groups
}

/** The record's own fields a filter can name. Linked fields are not filtered in this version. */
export function filterableFields(record: ExploreRecordType): ExploreDimension[] {
  return record.dimensions.filter((dimension) => dimension.hops === 0)
}

/** Whether a grain's limit is passed for the range. Over the limit the chart is replaced by a message. */
export function rangeTooLong(grain: Grain, from: string, to: string): boolean {
  if (grain === 'range') return false
  if (grain === 'day') return spanDays(from, to) > LIMITS.day
  if (grain === 'week') return Math.ceil(spanDays(from, to) / 7) > LIMITS.week
  return differenceInCalendarMonths(parseISO(to), parseISO(from)) + 1 > LIMITS.month
}

/** The coarser grain the "too long" message offers: day to week, week to month. */
export function coarserGrain(grain: Grain): Grain {
  return grain === 'day' ? 'week' : 'month'
}

/** The Engine request for the question. A split is one range bucket per group; a time grain has no split. */
export function requestFor(question: Question, record: ExploreRecordType): ExploreQueryRequest {
  const measure = measureOf(record, question.measure)
  const by = question.by !== '' ? [question.by] : []
  const request: ExploreQueryRequest = {
    metrics: [],
    measures: [{ record_type: record.record_type, agg: measure?.agg ?? 'count', field: measure?.field ?? undefined }],
    from: question.from,
    to: question.to,
    grain: by.length > 0 ? 'range' : question.grain,
  }
  if (by.length > 0) {
    request.dimensions = by
    if (question.top > 0) request.top = question.top
  }
  if (question.filters.length > 0) request.filters = question.filters.map((rule): ExploreFilter => ({ field: rule.field, op: '=', value: rule.value }))
  if (question.compare) request.compare = 'previous_period'
  return request
}

/** The question's data as rows: a total, one line per bucket, or one bar per group. */
export interface Bar {
  key: string
  label: string
  value: number
  before: number | null
  other: boolean
  /** The group's stored value, the one a drill filters by; undefined for the Other group and for a total. */
  group: string | undefined
  /** The row's time bucket, the day a period bar or row starts on; a period's drill reads its days from it. */
  bucket?: string
}

/** Bars for a split, largest first, Other always last. Without a split: one bar for the total. */
export function barsOf(rows: readonly ExploreRow[], previous: readonly ExploreRow[] | undefined, index: number, split: boolean): Bar[] {
  const before = new Map((previous ?? []).map((row) => [row.group.join('|'), row]))
  const bars = rows.map((row): Bar => {
    const key = row.group.join('|') || row.bucket
    const prior = before.get(row.group.join('|'))
    return {
      key,
      label: labelOfBar(row, split),
      value: numberOf(row.values[index]),
      before: previous ? beforeOf(prior?.values[index]) : null,
      other: row.group[0] === OTHER_GROUP,
      group: split && row.group[0] !== OTHER_GROUP ? row.group[0] : undefined,
      bucket: row.bucket,
    }
  })
  const named = bars.filter((bar) => !bar.other).sort((a, b) => b.value - a.value)
  return [...named, ...bars.filter((bar) => bar.other)]
}

/**
 * The drill behind a bar or a table row: the records its number adds up to, with the question's filters. Other has no
 * single group to list. A group drills over the question's range; a time period drills over its own days (clipped to
 * the range); a total over the range drills over the range.
 */
export function drillOf(question: Question, record: ExploreRecordType, bar: Bar, timeZone: string): DrillTarget | undefined {
  if (bar.other) return undefined
  const split = question.by !== ''
  const period = split || question.grain === 'range' || bar.bucket === undefined ? undefined : bucketSpan(bar.bucket, question.grain, question)
  if (split ? bar.group === undefined : (question.grain !== 'range' && period === undefined)) return undefined
  const span = period ?? { from: question.from, to: question.to }
  const measure = measureOf(record, question.measure)
  const filters = question.filters.map((rule): MetricFilter => ({ field: rule.field, op: '=', value: rule.value }))
  const group = split && bar.group !== undefined ? { [question.by]: bar.group } : undefined
  return {
    heading: `${bar.label} · ${recordNoun(record)}`,
    rangeText: rangeTextOf(span.from, span.to),
    request: { measure: { record_type: record.record_type, agg: measure?.agg ?? 'count', field: measure?.field, filters }, from: span.from, to: span.to, group },
    unit: measure?.format === 'currency' ? 'money' : 'count',
    timeZone,
  }
}

/** The unit a result's figures are drawn in: money when the Engine's result format for the metric says currency. */
export function unitOfResult(state: { kind: string; result?: ExploreResult }, record: ExploreRecordType, question: Question): ValueUnit {
  const metric = state.result?.metrics[0]
  const format = (metric !== undefined ? state.result?.formats?.[metric] : undefined) ?? measureOf(record, question.measure)?.format
  return format === 'currency' ? 'money' : 'count'
}

/** The dimensions a measure can be split by: a header measure is not split by a line dimension of the child table. */
export function splittableDimensions(record: ExploreRecordType, measureKey: string): ExploreDimension[] {
  const measure = measureOf(record, measureKey)
  if (measure?.level !== 'header') return record.dimensions
  return record.dimensions.filter((dimension) => dimension.level !== 'line')
}

// The name of a bar: Other, a record's title, the stored value, or Total when there is no split.
function labelOfBar(row: ExploreRow, split: boolean): string {
  if (row.group[0] === OTHER_GROUP) return row.label ?? 'Other'
  if (!split) return 'Total'
  return row.label ?? row.labels?.[0] ?? (row.group.join(' ') || '—')
}

/** Points for a line: one value per bucket in time order, the period before aligned by position. */
export function pointsOf(rows: readonly ExploreRow[], previous: readonly ExploreRow[] | undefined): { bucket: string; value: number; before: number | null }[] {
  const ordered = [...rows].sort((a, b) => a.bucket.localeCompare(b.bucket))
  const prior = [...(previous ?? [])].sort((a, b) => a.bucket.localeCompare(b.bucket))
  return ordered.map((row, position) => ({
    bucket: row.bucket,
    value: numberOf(row.values[0]),
    before: previous ? beforeOf(prior[position]?.values[0]) : null,
  }))
}

export function numberOf(value: ExploreValue | undefined): number {
  return beforeOf(value) ?? 0
}

/** A value of the period before: null when the Engine has none, so no change is shown for it. */
function beforeOf(value: ExploreValue | undefined): number | null {
  if (value === null || value === undefined) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

/** True when every value is zero or missing: the range has nothing to show. */
export function isEmptyResult(rows: readonly ExploreRow[]): boolean {
  return rows.every((row) => row.values.every((value) => numberOf(value) === 0))
}

/** The line's three axis values: the top, half and zero, with the top rounded up to a nice number. */
export function axisValues(values: readonly number[]): number[] {
  const top = axisTop(Math.max(0, ...values))
  return [top, top / 2, 0]
}

/** One table row: its name, value, share of the total and, with Compare, the period before and the change in percent. */
export interface TableLine {
  name: string
  value: number
  share: number
  before: number | null
  /** Percent change from the period before, or null when there is none to compare with. */
  change: number | null
}

export function tableLines(bars: readonly Bar[], total: number): TableLine[] {
  return bars.map((bar) => ({
    name: bar.label,
    value: bar.value,
    share: total > 0 ? (bar.value / total) * 100 : 0,
    before: bar.before,
    change: changeOf(bar.value, bar.before),
  }))
}

/** The percent change of a value from the period before; null when there is nothing to compare with. */
export function changeOf(value: number, before: number | null): number | null {
  return changePercent(String(value), before === null ? undefined : String(before))
}

/** The bars of a time question with no split: one per period, in time order, named as the axis names them. A range is one total. */
export function periodBars(bars: readonly Bar[], grain: Grain): Bar[] {
  if (grain === 'range') return [...bars]
  return bars.map((bar) => ({ ...bar, label: periodLabel(bar.key, grain) })).sort((a, b) => a.key.localeCompare(b.key))
}

/** A period as the axis names it: "Sep" for a month, "3 Nov" for a day or a week. */
export function periodLabel(bucket: string, grain: 'day' | 'week' | 'month'): string {
  const date = parseISO(bucket.slice(0, 10))
  return grain === 'month' ? format(date, 'MMM') : format(date, 'd MMM')
}

/** A change as the design writes it: "▲ 6.4%", or a dash when there is nothing to compare with. */
export function changeText(change: number | null): { text: string; tone: 'up' | 'down' | 'flat' | 'none' } {
  if (change === null) return { text: '—', tone: 'none' }
  const line = kpiChangeLine(change, undefined, 'percent')
  return { text: line.text, tone: line.tone }
}

/** The meta line under the title: the period, then the grain and the comparison. */
export function metaLine(question: Question, today: string): string {
  const parts = [periodText(question, today)]
  if (question.by === '' && question.grain !== 'range') parts.push(`by ${grainWord(question.grain)}`)
  if (question.compare) parts.push('compared with the period before')
  return parts.join(' · ')
}

function periodText(question: Question, today: string): string {
  if (question.choice === 'today' && question.from === today) return `Today: ${format(parseISO(today), 'EEE d MMM yyyy')}`
  const name = PERIOD_NAMES[question.choice]
  const span = `${format(parseISO(question.from), 'd MMM')} – ${format(parseISO(question.to), 'd MMM yyyy')}`
  return name ? `${name}: ${span}` : span
}

export const PERIOD_NAMES: Partial<Record<RangeChoice, string>> = {
  today: 'Today',
  last_7_days: 'Last 7 days',
  last_30_days: 'Last 30 days',
  last_3_months: 'Last 3 months',
  this_month: 'This month',
  last_month: 'Last month',
}

function grainWord(grain: Grain): string {
  const words: Record<Grain, string> = { range: 'range', day: 'day', week: 'week', month: 'month' }
  return words[grain]
}

/** The result title: "Total amount of expenses by product category". */
export function titleFor(question: Question, record: ExploreRecordType | undefined): string {
  const measure = record ? measureOf(record, question.measure) : undefined
  const head = `${measure?.label ?? 'Records'} of ${recordNoun(record)}`
  return question.by === '' ? head : `${head} by ${byWords(record, question.by)}`
}

export function rangeError(question: Question): RangeError | null {
  return question.choice === 'custom' ? customRangeError(question.from, question.to) : null
}

/** Records whose name is in the words the picker search typed: "wages" picks Wages. */
export function recordMatching(find: string, records: readonly ExploreRecordType[]): ExploreRecordType | undefined {
  const words = find.toLowerCase().trim()
  if (words === '') return undefined
  return records.find((record) => words.includes(record.label.toLowerCase()) || words.includes(recordNoun(record)))
}

/** A CSV of the rows on screen: plain numbers, with a units row under the header. */
export function csvOf(lines: readonly TableLine[], headers: { name: string; measure: string; compare: boolean }, unit: string): string {
  const head = ['Name', headers.measure, 'Share']
  const units = ['', unit, '%']
  if (headers.compare) {
    head.push('Period before', 'Change')
    units.push(unit, '%')
  }
  const body = lines.map((line) => {
    const cells = [line.name, String(line.value), round(line.share)]
    if (headers.compare) cells.push(line.before === null ? '' : String(line.before), line.change === null ? '' : round(line.change))
    return cells
  })
  return [head, units, ...body].map((row) => row.map(csvCell).join(',')).join('\n')
}

function round(value: number): string {
  return String(Math.round(value * 10) / 10)
}

function csvCell(value: string): string {
  // Spreadsheet apps can execute formula-like values when a CSV is opened.
  // Prefix an apostrophe before CSV quoting so user-controlled labels stay text.
  const safe = /^\s*[=+@-]/u.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** Picking a record type resets its measure, its split and its filters. */
export function chooseRecord(question: Question, record: ExploreRecordType): Question {
  return { ...question, recordType: record.record_type, measure: defaultMeasure(record), by: '', filters: [] }
}

/** A split is one range bucket, so it takes the range grain. One total with a bar becomes a line, which needs time. */
export function chooseBy(question: Question, path: string): Question {
  if (path !== '') return { ...question, by: path, grain: 'range', view: question.view === 'line' ? 'bar' : question.view }
  const view = question.view === 'bar' ? 'line' : question.view
  return { ...question, by: '', view, grain: view === 'line' && question.grain === 'range' ? 'month' : question.grain }
}

/** One value for the range draws no line, so the view moves to a bar. */
export function chooseGrain(question: Question, grain: Grain): Question {
  if (grain === 'range') return { ...question, grain, view: question.view === 'line' ? 'bar' : question.view }
  return { ...question, grain }
}

/** A line needs time: a range becomes by month. A split cannot be drawn as a line, so the split is cleared. */
export function chooseView(question: Question, view: View): Question {
  if (view !== 'line') return { ...question, view }
  return { ...question, view, by: '', grain: question.grain === 'range' ? 'month' : question.grain }
}

/** One value per field: adding a field that has a filter replaces it. */
export function addFilter(question: Question, rule: FilterRule): Question {
  return { ...question, filters: [...question.filters.filter((item) => item.field !== rule.field), rule] }
}

export function removeFilter(question: Question, field: string): Question {
  return { ...question, filters: question.filters.filter((item) => item.field !== field) }
}
