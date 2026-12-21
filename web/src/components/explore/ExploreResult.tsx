import type { ReactNode } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { CardDescription, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { fullValue, shortValue, type ValueUnit } from '@/components/ui/bar-chart-model'
import { LineChart } from '@/components/ui/line-chart'
import { SegmentedControl } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { Cluster, Grid, Inline, Stack } from '@/components/ui/stack'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { kpiChangeLine, kpiToneClass } from '@/components/ui/kpi-model'
import { asOfText } from '@/components/insights/insights-model'
import type { DrillTarget } from '@/components/drill/drill-model'
import { cn } from '@/lib/utils'
import { openPrintTableWindow } from '@/lib/print-table'
import type { ExploreMeta, ExploreRecordType, ExploreResult as ResultData } from '@/lib/api/explore'
import {
  axisValues, barsOf, byText, periodBars, changeOf, chooseView, coarserGrain, csvOf, drillOf, isEmptyResult, measureOf, metaLine, periodLabel, pointsOf, recordNoun, tableLines, titleFor, unitOfResult,
  type Bar, type Question, type View,
} from './explore-model'

/** What the result shows: data, or the blank state the question is in. */
export type ResultState =
  | { kind: 'dates' }
  | { kind: 'loading' }
  | { kind: 'forbidden' }
  | { kind: 'error' }
  | { kind: 'too-long'; days: number }
  /** A saved report whose question no longer runs: the reason and the day it broke, shown until it is saved again. */
  | { kind: 'broken'; name: string; reason: string; date?: string }
  | { kind: 'data'; result: ResultData; meta: ExploreMeta }

export interface ExploreResultProps {
  question: Question
  record: ExploreRecordType
  state: ResultState
  today: string
  currency: string
  precision: number | null
  onChange: (next: Question) => void
  onChooseRange: (choice: 'last_7_days') => void
  onRetry: () => void
  onPickOther: () => void
  /** Opens the drill panel for a bar or a table row that has records behind it. */
  onDrill: (target: DrillTarget) => void
  /** The saved report's actions: Save, or Save changes, Rename and Delete. */
  actions?: ReactNode
}

const VIEW_OPTIONS: { value: View; label: string }[] = [
  { value: 'bar', label: 'Bar' },
  { value: 'line', label: 'Line' },
  { value: 'table', label: 'Table' },
]

/** The result: title, meta line, Bar / Line / Table, a note, the body and "Data as of". Blank states replace the body. */
export function ExploreResult(props: Readonly<ExploreResultProps>) {
  const { question, record, state, today, onChange } = props
  const unit = unitOfResult(state, record, question)
  const asOf = state.kind === 'data' ? asOfText(state.meta.as_of) : null
  const timeZone = state.kind === 'data' ? (state.meta.time_zone ?? '') : ''
  const split = question.by !== ''
  const bars = state.kind === 'data' ? periodBars(barsOf(state.result.rows, state.result.previous, 0, split), split ? 'range' : question.grain) : []
  const exportPdf = () => exportReportPdf(question, record, bars, unit, props.currency, props.precision, today)
  return (
    <Stack className="min-w-0 gap-3">
      <Cluster className="flex-wrap items-start justify-between gap-3">
        <Stack className="min-w-0 gap-1">
          <CardTitle className="text-[17px] leading-6">{titleFor(question, record)}</CardTitle>
          <CardDescription className="text-xs">{metaLine(question, today)}</CardDescription>
        </Stack>
        <Cluster className="flex-wrap items-center gap-2">
          <SegmentedControl label="View" options={VIEW_OPTIONS} value={question.view} onChange={(view) => { onChange(chooseView(question, view)) }} />
          {state.kind === 'data' && bars.length > 0 && <Button type="button" variant="secondary" onClick={exportPdf}>Export PDF</Button>}
          {props.actions}
        </Cluster>
      </Cluster>
      <Note question={question} state={state} bars={bars} noun={recordNoun(record)} onChange={onChange} />
      <Stack className="min-w-0 rounded-ws-card border border-ws-line bg-ws-paper p-4" aria-busy={state.kind === 'loading' ? true : undefined}>
        <Body {...props} bars={bars} unit={unit} timeZone={timeZone} />
      </Stack>
      {asOf && <CardDescription className="text-xs text-ws-ink-3">{`Data as of ${asOf}`}</CardDescription>}
    </Stack>
  )
}

function exportReportPdf(question: Question, record: ExploreRecordType, bars: readonly Bar[], unit: ValueUnit, currency: string, precision: number | null, today: string) {
  const target = openPrintTableWindow()
  if (!target) return
  const total = bars.reduce((sum, bar) => sum + bar.value, 0)
  const lines = tableLines(bars, total)
  const compare = question.compare
  const measure = measureOf(record, question.measure)
  const dimension = question.by === '' ? 'Period' : byText(record, question.by)
  const beforeTotal = bars.every((bar) => bar.before !== null) ? bars.reduce((sum, bar) => sum + (bar.before ?? 0), 0) : null
  const columns = [dimension, measure?.label ?? 'Value', 'Share', ...(compare ? ['Period before', 'Change'] : [])]
  const rows = lines.map((line) => [line.name, fullValue(line.value, currency, precision, unit), `${String(Math.round(line.share))}%`, ...(compare ? [line.before === null ? '—' : fullValue(line.before, currency, precision, unit), changeLine(line.change).text] : [])])
  rows.push(['Total', fullValue(total, currency, precision, unit), total > 0 ? '100%' : '—', ...(compare ? [beforeTotal === null ? '—' : fullValue(beforeTotal, currency, precision, unit), ''] : [])])
  const filterText = question.filters.map((filter) => `${filter.fieldLabel}: ${filter.label}`).join(' · ')
  const chart = question.view === 'table' ? undefined : {
    kind: question.view,
    labels: bars.map((bar) => bar.label),
    values: bars.map((bar) => bar.value),
    before: bars.map((bar) => bar.before),
  }
  target.render({ title: titleFor(question, record), subtitle: [metaLine(question, today), filterText].filter(Boolean).join(' · '), columns, rows, chart })
}

// The note above the result. Only notes the Engine can back: history still building, and the nudge to show the top 5.
function Note({ question, state, bars, noun, onChange }: Readonly<{ question: Question; state: ResultState; bars: readonly Bar[]; noun: string; onChange: (next: Question) => void }>): ReactNode {
  if (state.kind !== 'data') return null
  if (state.meta.history?.state === 'building') {
    const percent = Math.round((state.meta.history.progress ?? 0) * 100)
    return <Alert tone="info" summary={`Still building history for ${noun}. Totals will grow as older records are read again (about ${String(percent)}% done).`} />
  }
  const groups = bars.filter((bar) => !bar.other).length
  if (question.by === '' || question.top !== 0 || groups <= 10) return null
  return (
    <Cluster className="flex-wrap items-center justify-between gap-3 rounded-ws-card bg-ws-surface-2 px-3.5 py-2.5">
      <CardDescription className="text-sm text-ws-ink-2">{`${String(groups)} groups is a lot to read. Show the top 5 and put the rest in Other?`}</CardDescription>
      <Button type="button" variant="secondary" onClick={() => { onChange({ ...question, top: 5 }) }}>Show top 5</Button>
    </Cluster>
  )
}

interface BodyProps extends ExploreResultProps {
  bars: readonly Bar[]
  unit: ValueUnit
  /** The shop's time zone from the query meta; drill record times are shown in it. */
  timeZone: string
}

// The body: loading, a blank state, or the data as bars, a line or a table.
function Body(props: Readonly<BodyProps>) {
  const { state, question, record, onChooseRange, onRetry, onPickOther, onChange } = props
  const noun = recordNoun(record)
  switch (state.kind) {
    case 'dates':
      return <Blank title="Pick the dates" text="Fix the dates above." />
    case 'loading':
      return <SkeletonRows />
    case 'forbidden':
      return (
        <Blank title={`You can’t see ${noun}`} text={`Your role doesn’t include ${noun}.`}>
          <Button type="button" variant="secondary" onClick={onPickOther}>Pick other records</Button>
        </Blank>
      )
    case 'error':
      return (
        <Blank title="Couldn’t load this report" text="Something went wrong on Assistant’s side. Your records are safe. Try again in a moment.">
          <Button type="button" variant="secondary" onClick={onRetry}>Try again</Button>
        </Blank>
      )
    case 'too-long':
      return <TooLong question={question} days={state.days} onChange={onChange} />
    case 'broken':
      return (
        <Blank title="This report needs fixing" text={brokenText(state)}>
          <Button type="button" variant="secondary" onClick={() => { document.querySelector<HTMLButtonElement>('[data-explore-by]')?.click() }}>Pick another “By” field</Button>
        </Blank>
      )
    case 'data':
      if (state.result.rows.length === 0 || isEmptyResult(state.result.rows)) {
        const when = question.choice === 'today' ? 'today' : 'in this range'
        const filtered = question.filters.length > 0 ? ' with these filters' : ''
        return (
          <Blank title={`No ${noun} ${when}${filtered}`} text="Totals for this range are 0. Try a longer range or remove a filter.">
            <Button type="button" variant="secondary" onClick={() => { onChooseRange('last_7_days') }}>Show last 7 days</Button>
          </Blank>
        )
      }
      return <Data {...props} result={state.result} />
  }
}

// The broken report's words: what was removed, the pack update's day when known, and where to go next.
function brokenText(state: Extract<ResultState, { kind: 'broken' }>): string {
  const when = state.date === undefined ? '' : ` on ${state.date}`
  const reason = state.reason.endsWith('.') ? state.reason : `${state.reason}.`
  return `${reason.slice(0, -1)}${when}. Pick another “By” field, then save.`
}

function TooLong({ question, days, onChange }: Readonly<{ question: Question; days: number; onChange: (next: Question) => void }>) {
  const coarser = coarserGrain(question.grain)
  const unit = question.grain === 'day' ? 'days' : 'weeks'
  return (
    <Blank title={`That’s too many ${unit} to show one by one`} text={`By ${question.grain} is ${String(days)} ${unit} for this range. Assistant shows up to 366 days by day, 157 weeks by week or 120 months by month.`}>
      <Button type="button" variant="secondary" onClick={() => { onChange({ ...question, grain: coarser }) }}>{`Show by ${coarser} instead`}</Button>
    </Blank>
  )
}

function Blank({ title, text, children }: Readonly<{ title: string; text: string; children?: ReactNode }>) {
  return <EmptyState title={title} text={text}>{children}</EmptyState>
}

function SkeletonRows() {
  return (
    <Stack className="gap-3" role="status" aria-label="Loading the report">
      {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-6 w-full" />)}
    </Stack>
  )
}

function Data(props: Readonly<BodyProps & { result: ResultData }>) {
  const { question, record, bars, unit, currency, precision, result, onDrill } = props
  // The drill's amounts take the unit the result is drawn in, which the Engine's formats decide.
  const drillFor = (bar: Bar) => { const target = drillOf(question, record, bar, props.timeZone); return target && { ...target, unit } }
  if (question.view === 'table') return <TableView question={question} record={record} bars={bars} unit={unit} currency={currency} precision={precision} drillFor={drillFor} onDrill={onDrill} />
  if (question.view === 'line' && question.by === '') {
    const grain = question.grain === 'range' ? 'month' : question.grain
    const points = pointsOf(result.rows, result.previous)
    const top = axisValues(points.map((point) => point.value))
    const first = points[0]?.bucket ?? ''
    const last = points.at(-1)?.bucket ?? ''
    return (
      <LineChart
        label={titleFor(question, record)}
        points={points.map((point) => ({ value: point.value, before: point.before }))}
        ticks={top}
        formatTick={(value) => shortValue(value, currency, unit)}
        startLabel={periodLabel(first, grain)}
        endLabel={periodLabel(last, grain)}
      />
    )
  }
  return <BarList label={titleFor(question, record)} bars={bars} unit={unit} currency={currency} precision={precision} compare={question.compare} drillFor={drillFor} onDrill={onDrill} />
}

// One row per group: the name, a bar to the largest value and the full value. With Compare, a grey bar under the bar and the change under the value.
// A row with records behind it is a button that opens the drill panel.
function BarList({ label, bars, unit, currency, precision, compare, drillFor, onDrill }: Readonly<{ label: string; bars: readonly Bar[]; unit: ValueUnit; currency: string; precision: number | null; compare: boolean; drillFor: (bar: Bar) => DrillTarget | undefined; onDrill: (target: DrillTarget) => void }>) {
  const scale = Math.max(1, ...bars.flatMap((bar) => [bar.value, bar.before ?? 0]))
  return (
    <Stack role="list" aria-label={label} className="gap-1.5">
      {bars.map((bar) => {
        const change = changeLine(changeOf(bar.value, bar.before))
        const amount = fullValue(bar.value, currency, precision, unit)
        const target = drillFor(bar)
        const cells = (
          <>
            <Inline className="truncate" title={`${bar.label}: ${amount}`}>{bar.label}</Inline>
            <Stack className="gap-1">
              <Stack className={cn('h-3.5 rounded-sm', bar.other ? 'bg-ws-line-2' : 'bg-ws-accent')} style={{ width: `${String((bar.value / scale) * 100)}%` }} />
              {compare && <Stack className="h-1.5 rounded-sm bg-ws-line-2" style={{ width: `${String(((bar.before ?? 0) / scale) * 100)}%` }} />}
            </Stack>
            <Stack className="items-end gap-0.5 text-right">
              <Inline className="font-semibold tabular-nums">{amount}</Inline>
              {compare && <Inline className={cn('text-xs font-semibold', change.className)}>{change.text}</Inline>}
            </Stack>
          </>
        )
        const grid = 'grid min-h-10 w-full grid-cols-[minmax(0,30%)_1fr_auto] items-center gap-3 text-sm'
        return (
          <Stack key={bar.key} role="listitem">
            {target ? (
              <Button type="button" variant="quiet" block aria-label={`${bar.label}: ${amount}. Select to see the records.`} onClick={() => { onDrill(target) }} className={cn(grid, 'h-auto px-0 font-normal hover:bg-ws-surface-2')}>
                {cells}
              </Button>
            ) : (
              <Grid className={grid}>{cells}</Grid>
            )}
          </Stack>
        )
      })}
    </Stack>
  )
}

// A change's words and colour: the arrow and the percent, success or red ink; a dash when there is nothing to compare.
function changeLine(change: number | null): { text: string; className: string } {
  if (change === null) return { text: '—', className: 'text-ws-ink-3' }
  const line = kpiChangeLine(change, undefined, 'percent')
  return { text: line.text, className: kpiToneClass(line, 'up') }
}

function TableView({ question, record, bars, unit, currency, precision, drillFor, onDrill }: Readonly<{ question: Question; record: ExploreRecordType; bars: readonly Bar[]; unit: ValueUnit; currency: string; precision: number | null; drillFor: (bar: Bar) => DrillTarget | undefined; onDrill: (target: DrillTarget) => void }>) {
  const compare = question.compare
  const total = bars.reduce((sum, bar) => sum + bar.value, 0)
  const lines = tableLines(bars, total)
  const measure = measureOf(record, question.measure)
  const by = question.by === '' ? 'Period' : byText(record, question.by)
  const beforeTotal = bars.every((bar) => bar.before !== null) ? bars.reduce((sum, bar) => sum + (bar.before ?? 0), 0) : null
  const exportCsv = () => { downloadCsv(`${recordNoun(record)}.csv`, csvOf(lines, { name: by, measure: measure?.label ?? 'Value', compare }, unit === 'money' ? currency : '')) }
  return (
    <Stack className="gap-3">
      <Stack role="region" aria-label={titleFor(question, record)} className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{by}</TableHead>
              <TableHead className="text-right">{measure?.label ?? 'Value'}</TableHead>
              <TableHead className="text-right">Share</TableHead>
              {compare && <TableHead className="text-right">Period before</TableHead>}
              {compare && <TableHead className="text-right">Change</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((line, index) => {
              const change = changeLine(line.change)
              const bar = bars.at(index)
              const target = bar ? drillFor(bar) : undefined
              return (
                <TableRow key={line.name}>
                  <TableCell>
                    {bar && target ? (
                      <Button type="button" variant="quiet" aria-label={`${bar.label}: ${fullValue(bar.value, currency, precision, unit)}. Select to see the records.`} onClick={() => { onDrill(target) }} className="h-auto px-0 font-medium">
                        {line.name}
                      </Button>
                    ) : (
                      line.name
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{fullValue(line.value, currency, precision, unit)}</TableCell>
                  <TableCell className="text-right tabular-nums">{`${String(Math.round(line.share))}%`}</TableCell>
                  {compare && <TableCell className="text-right tabular-nums">{line.before === null ? '—' : fullValue(line.before, currency, precision, unit)}</TableCell>}
                  {compare && <TableCell className={cn('text-right text-xs font-semibold', change.className)}>{change.text}</TableCell>}
                </TableRow>
              )
            })}
            <TableRow>
              <TableCell className="font-semibold">Total</TableCell>
              <TableCell className="text-right font-semibold tabular-nums">{fullValue(total, currency, precision, unit)}</TableCell>
              <TableCell className="text-right tabular-nums">{total > 0 ? '100%' : '—'}</TableCell>
              {compare && <TableCell className="text-right tabular-nums">{beforeTotal === null ? '—' : fullValue(beforeTotal, currency, precision, unit)}</TableCell>}
              {compare && <TableCell />}
            </TableRow>
          </TableBody>
        </Table>
      </Stack>
      <Cluster className="justify-end">
        <Button type="button" variant="secondary" onClick={exportCsv}>Export CSV</Button>
      </Cluster>
    </Stack>
  )
}

// The CSV of the rows on screen, as a file the browser saves.
function downloadCsv(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}
