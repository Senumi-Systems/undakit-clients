// Rules for saved Explore reports: how a question maps to the Engine's saved question and back, the names the save
// dialog suggests, and the words the report picker shows. Kept out of the component files so they export only components.
import { format, isValid, parseISO } from 'date-fns'
import type { ExploreRecordType, ReportVisibility, SavedAdHocMeasure, SavedQuestion, SavedReport } from '@/lib/api/explore'
import type { SavedEntry } from '@/components/insights/InsightsPicker'
import { defaultDateRange, defaultRangeName, type RangeChoice } from '@/components/insights/insights-model'
import { PERIOD_NAMES, byWords, defaultMeasure, recordNoun, searchFor, topOf, type FilterRule, type Grain, type Question, type View } from './explore-model'

/** The dialogs a saved report opens: save a new one, copy someone else's, rename, or delete. */
export type ReportDialogMode = 'save' | 'copy' | 'rename' | 'delete'

/** What the save dialog sends: the name and who can see the report. */
export interface ReportDraft {
  name: string
  visibility: ReportVisibility
}

/** The picker key of a saved report, so it never matches a dashboard name. */
export function reportKey(id: string): string {
  return `report:${id}`
}

const PERIODS: readonly RangeChoice[] = ['today', 'last_7_days', 'last_30_days', 'last_3_months', 'this_month', 'last_month', 'custom']
const GRAINS: readonly Grain[] = ['range', 'day', 'week', 'month']
const VIEWS: readonly View[] = ['bar', 'line', 'table']

/** The Engine's saved question for an Explore question. A preset is saved by name; custom keeps its dates. */
export function savedQuestionOf(question: Question): SavedQuestion {
  const period = question.choice
  return {
    record_type: question.recordType,
    measure: question.measure,
    by: question.by === '' ? [] : [question.by],
    grain: question.grain,
    view: question.view,
    top: question.top,
    period,
    ...(period === 'custom' ? { from: question.from, to: question.to } : {}),
    filters: question.filters.map((rule) => ({ field: rule.field, op: '=', value: rule.value })),
    ...(question.compare ? { compare: 'previous_period' } : {}),
  }
}

function defaultMeasureOf(record: ExploreRecordType | undefined): string {
  return record ? defaultMeasure(record) : ''
}

/** The question a saved report reopens with, from its saved question. Dates of a preset count from today. */
export function questionOfSaved(report: SavedReport, record: ExploreRecordType | undefined, today: string): Question {
  return questionOfSavedQuestion(report.question, record, today)
}

/** The question a saved question (a report's, or a pinned tile's) reopens with. */
export function questionOfSavedQuestion(saved: SavedQuestion, record: ExploreRecordType | undefined, today: string): Question {
  const choice = PERIODS.find((name) => name === saved.period) ?? 'custom'
  const range = choice === 'custom' ? { from: saved.from ?? today, to: saved.to ?? today } : defaultDateRange(defaultRangeName(choice), today)
  const grain = GRAINS.find((name) => name === saved.grain) ?? 'month'
  const view = VIEWS.find((name) => name === saved.view) ?? 'bar'
  const filters: FilterRule[] = (saved.filters ?? []).map((filter) => {
    const value = typeof filter.value === 'string' ? filter.value : JSON.stringify(filter.value)
    return { field: filter.field, value, label: value, fieldLabel: record?.dimensions.find((dimension) => dimension.path === filter.field)?.label ?? filter.field }
  })
  return {
    recordType: saved.record_type ?? '',
    measure: saved.measure ?? defaultMeasureOf(record),
    by: saved.by?.[0] ?? '',
    grain,
    view,
    top: topOf(String(saved.top ?? 0)),
    filters,
    compare: saved.compare === 'previous_period',
    choice,
    from: range.from,
    to: range.to,
  }
}

/** Whether two questions ask the same thing, so a saved report is "unchanged" while its question still matches. */
export function sameQuestion(a: Question, b: Question): boolean {
  return JSON.stringify(searchFor(a)) === JSON.stringify(searchFor(b))
}

/** The URL search that opens a saved report in Explore: its question's parameters and the report's id. */
export function reportSearch(report: SavedReport, record: ExploreRecordType | undefined, today: string): Record<string, string> {
  return { ...searchFor(questionOfSaved(report, record, today)), report: report.id }
}

/** The Explore search an Ask Assistant card's "Open in Insights" opens: the card's saved question, read as a report's is. */
export function insightsSearchOf(saved: SavedQuestion, today: string): Record<string, string> {
  return searchFor(questionOfSavedQuestion(asReportQuestion(saved), undefined, today))
}

/** An ad-hoc question as the saved question Explore reads: its record type and catalog measure key, its filters first. */
export function asReportQuestion(saved: SavedQuestion): SavedQuestion {
  const adHoc = saved.ad_hoc
  if (!adHoc) return saved
  return {
    ...saved,
    ad_hoc: undefined,
    record_type: adHoc.record_type,
    measure: measureKeyOf(adHoc),
    filters: [...(adHoc.filters ?? []), ...(saved.filters ?? [])],
  }
}

/** The catalog key of an ad-hoc aggregate: "count", "sum:<field>" or "distinct:<field>". Empty when the aggregate is unknown. */
export function measureKeyOf(adHoc: SavedAdHocMeasure): string {
  if (adHoc.agg === 'count') return 'count'
  if (adHoc.agg === 'sum') return `sum:${adHoc.field ?? ''}`
  if (adHoc.agg === 'count_distinct') return `distinct:${adHoc.field ?? ''}`
  return ''
}

/** The name the save dialog suggests: "Expenses by category, last 3 months", from the question as it stands. */
export function suggestedName(question: Question, record: ExploreRecordType | undefined): string {
  const noun = recordTitle(record)
  const split = question.by === '' ? '' : ` by ${byWords(record, question.by)}`
  const range = question.choice === 'custom' ? '' : (PERIOD_NAMES[question.choice] ?? '').toLowerCase()
  return range === '' ? `${noun}${split}` : `${noun}${split}, ${range}`
}

/** The record type in the words the dialogs use: "Expenses", "Sales". */
export function recordTitle(record: ExploreRecordType | undefined): string {
  return capitalize(recordNoun(record))
}

/** The picker's entries for the saved reports the caller can see, by name. Records the caller cannot read show their key. */
export function savedEntries(reports: readonly SavedReport[], me: string, records: readonly ExploreRecordType[], today: string): SavedEntry[] {
  return [...reports].sort((a, b) => a.name.localeCompare(b.name)).map((report) => {
    const record = records.find((item) => item.record_type === report.question.record_type)
    const recordLabel = record ? recordTitle(record) : (report.question.record_type ?? '')
    return {
      id: report.id,
      name: report.name,
      subLine: pickerSubLine(report, me, recordLabel),
      needsFixing: report.broken !== undefined,
      search: reportSearch(report, record, today),
    }
  })
}

/** A report's line in the picker: owner, record type and "only you". */
export function pickerSubLine(report: SavedReport, me: string, recordLabel: string): string {
  // TODO(design-data): the Engine gives the owner's user name only; the board shows the owner's display name for others.
  const who = report.owner === me ? 'You' : report.owner_name
  const parts = [who, recordLabel, report.visibility === 'private' ? 'only you' : undefined].filter((part): part is string => part !== undefined && part !== '')
  return parts.join(' · ')
}

/**
 * What broke a report, in the words the result area uses: "Reason was removed from Stock moves". The record type's label
 * comes from the catalog; a kind this sentence does not name keeps the Engine's label.
 */
export function brokenSentence(report: SavedReport, records: readonly ExploreRecordType[]): string {
  const broken = report.broken
  if (!broken) return ''
  if (broken.kind !== 'missing_field') return broken.label
  const record = records.find((item) => item.record_type === broken.record_type)
  const from = record ? recordTitle(record) : (broken.record_type ?? '')
  return from === '' ? `${broken.label} was removed` : `${broken.label} was removed from ${from}`
}

/** The date a report broke, as the result area says it: "18 Nov". */
export function brokenDate(report: SavedReport): string | undefined {
  if (!report.broken_at) return undefined
  const when = parseISO(report.broken_at)
  return isValid(when) ? format(when, 'd MMM') : undefined
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
