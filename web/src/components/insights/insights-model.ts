// Rules for the Insights page: range presets, change math, value text and chart rows. Kept out of the component file so it exports only components.
import { addDays, differenceInCalendarMonths, endOfMonth, format, isValid, parseISO, startOfMonth, subMonths } from 'date-fns'
import { formatDisplayNumber } from '@/lib/formatters'
import { formatCurrency } from '@/lib/site-settings'
import type { DashboardChart, DashboardDefinition, DashboardTile, MetricQueryRequest, MetricRow, MetricSummary, MetricValue } from '@/lib/api/insights'
import { reportKey } from '@/components/explore/explore-reports'
import { granularityFor, presetDays, spanDays, type DateRange } from '@/components/ui/date-range-model'
import type { BarDatum } from '@/components/ui/bar-chart'
import type { RankedRow } from '@/components/ui/ranked-bars'
import type { KpiChangeUnit } from '@/components/ui/kpi-model'

const DATE = 'yyyy-MM-dd'
type Grain = MetricQueryRequest['grain']
/** The group the Engine gives every bucket past its top N. */
export const OTHER_GROUP = '__other__'
/** Engine error when a custom range is longer than its limit. */
export const RANGE_TOO_LARGE = 'metrics.range_too_large'

export type DefaultRange = 'today' | 'last_7_days' | 'last_30_days' | 'last_3_months' | 'this_month' | 'last_month'
/** What the range control shows: a named period, or dates the person typed. */
export type RangeChoice = DefaultRange | 'custom'
const DEFAULT_RANGES: readonly DefaultRange[] = ['today', 'last_7_days', 'last_30_days', 'last_3_months', 'this_month', 'last_month']

/** The period a dashboard's default_range names. Not set means today; an unknown name falls back to the last 30 days. */
export function defaultRangeName(value: string): DefaultRange {
  if (value === '') return 'today'
  return DEFAULT_RANGES.find((name) => name === value) ?? 'last_30_days'
}

/** The range a period names, counted from today (yyyy-MM-dd). Compare is off unless asked for. */
export function defaultDateRange(name: DefaultRange, today: string, compare = false): DateRange {
  const now = parseDay(today)
  const span = (from: Date, to: Date) => ({ from: format(from, DATE), to: format(to, DATE) })
  const days: Record<DefaultRange, { from: string; to: string }> = {
    today: presetDays('today', today),
    last_7_days: presetDays('7d', today),
    last_30_days: presetDays('30d', today),
    // Three calendar months: from the first day two months back to today, as the Explore board names it.
    last_3_months: span(startOfMonth(subMonths(now, 2)), now),
    this_month: presetDays('month', today),
    last_month: span(startOfMonth(subMonths(now, 1)), endOfMonth(subMonths(now, 1))),
  }
  const chosen = days[name]
  return { ...chosen, granularity: granularityFor(chosen.from, chosen.to), compare }
}

/** The period before, named by the range's length: "the day before", "the week before", "the month before". */
export function comparisonLabel(range: { from: string; to: string }): string {
  const days = spanDays(range.from, range.to)
  if (days === 1) return 'the day before'
  if (days === 7) return 'the week before'
  // A calendar month starts on the first; a rolling 30 days is not a month.
  if (days >= 28 && days <= 31 && range.from.endsWith('-01')) return 'the month before'
  return 'the period before'
}

/** A time chart over a single day shows the seven days ending that day; other ranges chart themselves. */
export function chartSpan(range: DateRange): DateRange {
  if (spanDays(range.from, range.to) !== 1) return range
  return { ...range, from: format(addDays(parseDay(range.to), -6), DATE), granularity: 'day' }
}

/** The time of an as_of stamp as HH:mm:ss, or null when there is none. */
export function asOfText(value: string | undefined): string | null {
  if (!value) return null
  const date = parseISO(value)
  return isValid(date) ? format(date, 'HH:mm:ss') : null
}

/** A ratio (average sale) is a rate: its change is a percent with no period words. */
export function isRatio(metric: MetricSummary | undefined): boolean {
  return metric?.type === 'ratio'
}

/** A record count is whole units and never shows decimals. A sum of quantities (12.5 kg) is not a count and keeps its decimals. */
export function isCount(metric: MetricSummary | undefined): boolean {
  return metric?.type === 'count'
}

/** A count changes by whole units; money and ratios change by a percent. */
export function changeUnit(metric: MetricSummary | undefined): KpiChangeUnit {
  return metric?.format === 'number' && !isRatio(metric) ? 'count' : 'percent'
}

/** A tile's label: sums and counts name a single day ("Sales today"); ratios do not ("Average sale"). */
export function tileLabel(label: string, metric: MetricSummary | undefined, range: DateRange): string {
  return spanDays(range.from, range.to) === 1 && !isRatio(metric) ? `${label} today` : label
}

/** What a tile's change is compared with, for every tile alike: the same weekday last week on one day, the period before otherwise. */
export function tileComparedWith(range: DateRange): string | undefined {
  if (spanDays(range.from, range.to) === 1) return `last ${format(addDays(parseDay(range.to), -7), 'EEE')}`
  return comparisonLabel(range)
}

/** The same range a week earlier: the comparison for a single day. */
export function weekBefore(range: DateRange): DateRange {
  const shift = (day: string) => format(addDays(parseDay(day), -7), DATE)
  return { ...range, from: shift(range.from), to: shift(range.to), compare: false }
}

/** The change between now and the comparison: a count's whole difference, or a percent. Null when there is nothing to compare. */
export function changeFor(current: MetricValue, previous: MetricValue | undefined, unit: KpiChangeUnit): number | null {
  if (unit === 'percent') return changePercent(current, previous)
  if (current === null || previous === undefined || previous === null) return null
  const now = Number(current)
  const before = Number(previous)
  return Number.isFinite(now) && Number.isFinite(before) ? now - before : null
}

/** The page toggle decides the compare period for tiles and time charts: the same span before the range, or none. */
export function compareFor(range: DateRange): string {
  return range.compare ? 'previous_period' : ''
}

/** Percent change from the period before, or null when there is nothing to compare. */
export function changePercent(current: MetricValue, previous: MetricValue | undefined): number | null {
  if (current === null || previous === undefined || previous === null) return null
  const now = Number(current)
  const before = Number(previous)
  if (!Number.isFinite(now) || !Number.isFinite(before)) return null
  // Nothing before, or nothing now: there is no percentage to show, so the change is a dash, never +100%.
  if (before === 0) return null
  return ((now - before) / Math.abs(before)) * 100
}

/** Value text by the metric's format. A null value is a dash, never zero. */
export function valueText(value: MetricValue | undefined, metric: MetricSummary | undefined, currency: string, precision?: number | null): string {
  if (value === null || value === undefined) return '—'
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  if (metric?.format === 'currency') return formatCurrency(number, currency, precision)
  if (metric?.format === 'percent') return `${formatDisplayNumber(number, { maximumFractionDigits: 1 })}%`
  if (isCount(metric)) return formatDisplayNumber(Math.round(number), { maximumFractionDigits: 0 })
  return formatDisplayNumber(number)
}

/** A chart value as a number for drawing; a null value draws as none. */
export function drawValue(value: MetricValue | undefined): number {
  const number = Number(value ?? 0)
  return Number.isFinite(number) ? number : 0
}

/** True when every value in a chart is zero or null, so the chart shows its empty state. */
export function chartIsEmpty(values: readonly (MetricValue | undefined)[]): boolean {
  return values.every((value) => drawValue(value) === 0)
}

/** Time buckets as bars, the period before aligned by position. */
export function timeBars(rows: readonly MetricRow[], previous: readonly MetricRow[] | undefined, index: number): BarDatum[] {
  const ordered = [...rows].sort((a, b) => a.bucket.localeCompare(b.bucket))
  const before = previous ? [...previous].sort((a, b) => a.bucket.localeCompare(b.bucket)) : undefined
  return ordered.map((row, position) => {
    const datum: BarDatum = { date: row.bucket, value: drawValue(row.values[index]) }
    const prior = before?.[position]
    if (before) datum.before = drawValue(prior?.values[index])
    return datum
  })
}

/** The name a group shows: its Engine label, else the record titles of its group, else the group key itself. */
export function groupLabel(row: MetricRow): string {
  return row.label ?? (row.labels?.join(' ') || row.group.join(' ') || row.bucket)
}

/** Groups as ranked rows, largest first, with the Other group last whatever its size. A row with no group value is not a group and is left out. */
export function rankedRows(rows: readonly MetricRow[], index: number): RankedRow[] {
  const groups = rows.filter((row) => row.group.some((value) => value !== ''))
  const others = groups.filter((row) => row.group[0] === OTHER_GROUP)
  const named = groups.filter((row) => row.group[0] !== OTHER_GROUP).sort((a, b) => drawValue(b.values[index]) - drawValue(a.values[index]))
  return [...named, ...others].map((row) => ({
    key: row.group.join('|') || row.bucket,
    label: groupLabel(row),
    value: drawValue(row.values[index]),
  }))
}

/** The bucket label of a day, as the Engine names it. */
export function dayOf(bucket: string): string {
  return bucket.slice(0, 10)
}

/** Day range for one bar: the bar's own day. */
export function barDrill(date: string): { from: string; to: string } {
  return { from: dayOf(date), to: dayOf(date) }
}

export function isRangeTooLarge(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: unknown }).code === RANGE_TOO_LARGE
}

function parseDay(text: string): Date {
  return new Date(`${text}T00:00:00`)
}

/** One tile: its metric over the whole range, as one range bucket, with the period before when asked. */
export function tileRequest(tile: DashboardTile, range: DateRange, compare: boolean): MetricQueryRequest {
  return { metrics: [tile.metric], from: range.from, to: range.to, grain: 'range', compare: compare ? 'previous_period' : undefined }
}

// A time chart draws at most this many bars.
const MAX_BARS = 31
const GRAINS: Grain[] = ['day', 'week', 'month']

/** The bars a grain draws over a span: days, weeks or calendar months, counted both ends. */
function barsAt(grain: Grain, from: string, to: string): number {
  const days = spanDays(from, to)
  if (grain === 'day') return days
  if (grain === 'week') return Math.ceil(days / 7)
  return differenceInCalendarMonths(parseDay(to), parseDay(from)) + 1
}

/**
 * The grain a time chart draws at: the one asked for (the definition's grain, else the range's), coarsened day to week to
 * month until it draws at most 31 bars over the span. A definition's explicit grain is never finer than the bars allow.
 */
export function timeChartGrain(chart: DashboardChart, range: { from: string; to: string; granularity: Grain }): Grain {
  const asked = grainOf(chart.grain) ?? range.granularity
  const fits = GRAINS.slice(GRAINS.indexOf(asked)).find((grain) => barsAt(grain, range.from, range.to) <= MAX_BARS)
  return fits ?? 'month'
}

/** One chart: by time as day, week or month buckets, or by a dimension as one range with its top groups. */
export function chartRequest(chart: DashboardChart, range: DateRange): MetricQueryRequest {
  const byTime = chart.by === 'time'
  const grain: Grain = byTime ? timeChartGrain(chart, range) : 'range'
  return {
    metrics: chart.metrics,
    dimensions: byTime ? [] : [chart.by],
    from: range.from,
    to: range.to,
    grain,
    top: chart.top === undefined || chart.top === 0 ? undefined : chart.top,
    compare: byTime ? compareFor(range) || undefined : undefined,
  }
}

export function grainOf(value: string | undefined): Grain | undefined {
  return value === 'day' || value === 'week' || value === 'month' ? value : undefined
}

/** A time chart's title names its grain: "Profit by week". A "by day" the definition already has is replaced, not repeated. */
export function timeChartTitle(title: string, grain: Grain): string {
  const base = title.replace(/ by (day|week|month)$/i, '')
  return grain === 'range' ? base : `${base} by ${grain}`
}

/** Whether a report matches the picker search: case-insensitive, anywhere in its name or its sub-line. An empty search matches everything. */
export function reportMatches(search: string, ...texts: (string | undefined)[]): boolean {
  const needle = search.trim().toLowerCase()
  if (needle === '') return true
  return texts.some((text) => text?.toLowerCase().includes(needle) === true)
}

/** The line under the open report's name: its kind and pack, Explore, or the saved report's owner and record type. */
export function switcherSubLine(currentKey: string, reports: readonly DashboardDefinition[], saved: readonly { id: string; subLine: string }[]): string {
  const dashboard = reports.find((report) => report.name === currentKey)
  if (dashboard) return dashboard.pack ? `Dashboard · ${dashboard.pack} pack` : 'Dashboard'
  const mine = saved.find((report) => reportKey(report.id) === currentKey)
  return mine?.subLine ?? 'Explore'
}
