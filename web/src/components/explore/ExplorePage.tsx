import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { customRangeError, spanDays } from '@/components/ui/date-range-model'
import { EXPLORE_KEY, InsightsPicker } from '@/components/insights/InsightsPicker'
import { switcherSubLine } from '@/components/insights/insights-model'
import { InsightsHeader } from '@/components/insights/InsightsHeader'
import { InsightsRange } from '@/components/insights/InsightsRange'
import { defaultDateRange, type RangeChoice } from '@/components/insights/insights-model'
import { UndakitApiError } from '@/lib/api/client'
import { fetchDashboards } from '@/lib/api/insights'
import { queryExplore, type ExploreMeta, type ExploreRecordType, type ExploreResult as ResultData, type SavedReport } from '@/lib/api/explore'
import { useSiteSettings } from '@/lib/site-settings'
import { Stack } from '@/components/ui/stack'
import { DrillPanel } from '@/components/drill/DrillPanel'
import type { DrillTarget } from '@/components/drill/drill-model'
import { ExploreBuilder } from './ExploreBuilder'
import { RecordCards } from './RecordCards'
import { ExploreResult, type ResultState } from './ExploreResult'
import {
  chooseRecord, questionForSearch, rangeError, rangeTooLong, requestFor, searchFor, type Question,
} from './explore-model'
import { brokenDate, brokenSentence, questionOfSaved, recordTitle, reportKey, sameQuestion } from './explore-reports'
import { ReportActions } from './ReportActions'
import { usePinDashboard } from './use-pin-dashboard'
import { ReportDialog } from './ReportDialog'
import { useReportActions } from './use-report-actions'
import { useCatalogRecords, useSavedReports } from './use-saved-reports'

const WHOLE_UNITS = 0

/** Explore: build a question by picking, see its result. The question lives in the URL, so a link reopens it. */
export function ExplorePage({ raw, today }: Readonly<{ raw: Record<string, unknown>; today: string }>) {
  const navigate = useNavigate()
  const settings = useSiteSettings()
  const currency = settings.data?.currency ?? ''
  // Amounts in rows and tables are whole units with the currency (design rule), as the Insights tiles are.
  const precision = WHOLE_UNITS
  const catalog = useCatalogRecords()
  const dashboards = useQuery({ queryKey: ['insights', 'dashboards'], queryFn: fetchDashboards, staleTime: 60_000, retry: false })
  const saved = useSavedReports(today)
  const records = catalog.data ?? []
  const { question, record } = questionForSearch(raw, today, records)
  // The saved report the URL names, when the caller can see it. The URL holds its question while it is open.
  const report = saved.reports.find((item) => item.id === raw.report)
  const [draft, setDraft] = useState({ from: question.from, to: question.to })
  const [drill, setDrill] = useState<DrillTarget | null>(null)
  const actions = useReportActions({ question, record, report, isAdmin: saved.isAdmin, today })

  const setQuestion = (next: Question) => {
    const search = report ? { ...searchFor(next), report: report.id } : searchFor(next)
    void navigate({ to: '/workspace/insights/explore', search, replace: true })
  }
  const chooseRange = (choice: RangeChoice) => {
    if (choice === 'custom') {
      setQuestion({ ...question, choice })
      return
    }
    const range = defaultDateRange(choice, today, question.compare)
    setDraft({ from: range.from, to: range.to })
    setQuestion({ ...question, choice, from: range.from, to: range.to })
  }
  const editDraft = (dates: { from: string; to: string }) => {
    setDraft(dates)
    if (customRangeError(dates.from, dates.to) === null) setQuestion({ ...question, choice: 'custom', from: dates.from, to: dates.to })
  }
  const toggleCompare = (compare: boolean) => { setQuestion({ ...question, compare }) }
  const pickOther = () => {
    const other = records.find((item) => item.record_type !== question.recordType)
    if (other) setQuestion(chooseRecord(question, other))
  }

  // A broken report shows its state instead of a result, until its question is changed and saved.
  const broken = brokenReport(report, record, question, today)
  const { state, query } = useResult({ question, record, records, catalogReady: catalog.isSuccess, broken })
  const error = rangeError(question)
  const showCards = !record
  // Pin to dashboard: the administrator, a record to ask about and a result on screen.
  const pin = usePinDashboard({ dashboards: dashboards.data, isAdmin: saved.isAdmin, record, report, question, shown: broken === undefined })

  return (
    <Stack className="min-w-0 gap-4">
      <InsightsHeader
        switcher={<InsightsPicker title={report?.name ?? 'Explore'} subLine={switcherSubLine(report ? reportKey(report.id) : EXPLORE_KEY, dashboards.data ?? [], saved.entries)} currentKey={report ? reportKey(report.id) : EXPLORE_KEY} reports={dashboards.data ?? []} saved={saved.entries} />}
        range={<InsightsRange choice={question.choice} draft={draft} error={error} compare={question.compare} onChoose={chooseRange} onDraft={editDraft} onCompare={toggleCompare} />}
      />
      <Stack className="gap-5 desk:grid desk:grid-cols-[300px_minmax(0,1fr)] desk:items-start desk:gap-0">
        <Stack className="min-w-0 gap-3 border-ws-line desk:min-h-[480px] desk:border-r desk:pr-5">
          <ExploreBuilder records={records} record={record} question={question} onChange={setQuestion} />
        </Stack>
        <Stack className="min-w-0 gap-3 desk:pl-5">
          {showCards ? (
            <RecordCards records={records} onPick={(item) => { setQuestion(chooseRecord(question, item)) }} />
          ) : (
            <ExploreResult
              question={question}
              record={record}
              state={state}
              today={today}
              currency={currency}
              precision={precision}
              onChange={setQuestion}
              onChooseRange={(choice) => { chooseRange(choice) }}
              onRetry={() => { void query.refetch() }}
              onPickOther={pickOther}
              onDrill={setDrill}
              actions={<HeaderActions record={record} report={report} me={saved.me} actions={actions} onPin={pin.onPin} />}
            />
          )}
        </Stack>
      </Stack>
      {drill && <DrillPanel target={drill} onClose={() => { setDrill(null) }} />}
      <ReportDialogHost record={record} isAdmin={saved.isAdmin} actions={actions} />
      {pin.host}
    </Stack>
  )
}

type Actions = ReturnType<typeof useReportActions>

// Whether the caller saved the report: its owner's user name is the signed-in user's.
function isMine(report: SavedReport | undefined, me: string): boolean {
  return me !== '' && report?.owner === me
}

// The saved report's header actions, for a record the caller can explore.
function HeaderActions({ record, report, me, actions, onPin }: Readonly<{ record: ExploreRecordType | undefined; report: SavedReport | undefined; me: string; actions: Actions; onPin?: () => void }>) {
  if (!record) return null
  return (
    <ReportActions
      mine={isMine(report, me)}
      busy={actions.busy}
      onSave={() => { actions.open(report ? 'copy' : 'save') }}
      onSaveChanges={actions.saveChanges}
      onRename={() => { actions.open('rename') }}
      onDelete={() => { actions.open('delete') }}
      onPin={onPin}
    />
  )
}

// The save, copy, rename or delete dialog while one is open.
function ReportDialogHost({ record, isAdmin, actions }: Readonly<{ record: ExploreRecordType | undefined; isAdmin: boolean; actions: Actions }>) {
  if (!actions.dialog || !actions.defaults || !record) return null
  return (
    <ReportDialog
      key={actions.dialog.key}
      mode={actions.dialog.mode}
      initialName={actions.defaults.initialName}
      initialVisibility={actions.defaults.initialVisibility}
      recordTitle={recordTitle(record)}
      canShare={isAdmin}
      takenName={actions.takenName}
      busy={actions.busy}
      onClose={actions.close}
      onSubmit={actions.submit}
    />
  )
}

// The result of the question: its query, or the state that stands in for it (a broken report, dates, a range, a failure).
function useResult({ question, record, records, catalogReady, broken }: { question: Question; record: ExploreRecordType | undefined; records: readonly ExploreRecordType[]; catalogReady: boolean; broken: SavedReport | undefined }) {
  const error = rangeError(question)
  const tooLong = record !== undefined && rangeTooLong(question.grain, question.from, question.to)
  const request = record ? requestFor(question, record) : undefined
  const query = useQuery({
    queryKey: ['explore', 'query', request],
    enabled: request !== undefined && !tooLong && error === null && broken === undefined,
    queryFn: ({ signal }) => (request ? queryExplore(request, signal) : Promise.reject(new Error('no question'))),
    staleTime: 30_000,
    retry: false,
  })
  const state: ResultState = broken ? brokenState(broken, records) : resultState({ question, record, catalogReady, tooLong, days: spanDays(question.from, question.to), error, query })
  return { state, query }
}

// The report when it is broken and its question is still the stored one; a changed question is tried, not shown as broken.
function brokenReport(report: SavedReport | undefined, record: ExploreRecordType | undefined, question: Question, today: string): SavedReport | undefined {
  if (!report?.broken) return undefined
  if (record && !sameQuestion(question, questionOfSaved(report, record, today))) return undefined
  return report
}

// A broken saved report's state: its name, the day it broke and the Engine's reason.
function brokenState(report: SavedReport, records: readonly ExploreRecordType[]): ResultState {
  return { kind: 'broken', name: report.name, reason: brokenSentence(report, records), date: brokenDate(report) }
}

interface StateInput {
  question: Question
  record: ExploreRecordType | undefined
  catalogReady: boolean
  tooLong: boolean
  days: number
  error: string | null
  query: { data?: { result: ResultData; meta: ExploreMeta }; error: unknown }
}

// What the result shows for the question: the data, loading, or the blank state that explains why there is none.
function resultState({ question, record, catalogReady, tooLong, days, error, query }: StateInput): ResultState {
  if (catalogReady && question.recordType !== '' && !record) return { kind: 'forbidden' }
  if (error) return { kind: 'dates' }
  if (tooLong) return { kind: 'too-long', days }
  if (query.error) return isForbidden(query.error) ? { kind: 'forbidden' } : { kind: 'error' }
  if (query.data) return { kind: 'data', result: query.data.result, meta: query.data.meta }
  return { kind: 'loading' }
}

function isForbidden(error: unknown): boolean {
  return error instanceof UndakitApiError && (error.status === 403 || error.code === 'metrics.forbidden')
}

