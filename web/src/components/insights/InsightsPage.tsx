import { useMemo, useState } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { BarChart } from '@/components/ui/bar-chart'
import type { ValueUnit } from '@/components/ui/bar-chart-model'
import { dayText } from '@/components/ui/bar-chart-model'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { customRangeError, granularityFor, spanDays, type DateRange } from '@/components/ui/date-range-model'
import { parseDateValue } from '@/components/ui/date-value'
import { EmptyState } from '@/components/ui/empty-state'
import { KpiTile } from '@/components/ui/kpi-tile'
import { KPI_GRID_CLASS, KPI_GRID_CONTAINER } from '@/components/ui/kpi-model'
import { RankedBars } from '@/components/ui/ranked-bars'
import { Grid, Stack } from '@/components/ui/stack'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { fetchMetrics, queryMetrics, type DashboardChart, type DashboardDefinition, type DashboardTile, type MetricPart, type MetricQueryResult, type MetricSummary } from '@/lib/api/insights'
import { resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { DrillPanel } from '@/components/drill/DrillPanel'
import { MadeOfPanel } from '@/components/drill/MadeOfPanel'
import { plainEngineError, rangeTextOf, type DrillTarget } from '@/components/drill/drill-model'
import { InsightsPicker } from './InsightsPicker'
import { InsightsHeader } from './InsightsHeader'
import { useInsightsViewStore } from '@/lib/insights-view'
import { switcherSubLine } from './insights-model'
import { useCatalogRecords, useSavedReports } from '@/components/explore/use-saved-reports'
import { PinnedTile } from './PinnedTile'
import { InsightsRange } from './InsightsRange'
import { DashboardExportActions } from './DashboardExportActions'
import './insights-print.css'
import {
  asOfText, barDrill, changeFor, changeUnit, chartIsEmpty, chartRequest, chartSpan, compareFor, defaultDateRange, defaultRangeName,
  OTHER_GROUP, groupLabel, rankedRows, tileComparedWith, tileLabel, tileRequest, timeBars, timeChartGrain, timeChartTitle, valueText, weekBefore, type RangeChoice,
} from './insights-model'

/** The drill panel's target, and the chart and the bar or group picked, so its mark stays drawn. */
export interface DrillSelection {
  /** The dashboard it was opened from; a drill belongs to that report only. */
  dashboard: string
  target: DrillTarget
  chartId?: string
  key?: string
}

/** The Made of panel, opened from a derived tile: the dashboard it belongs to and the metric it shows. */
interface MadeOfSelection {
  dashboard: string
  metric: string
}

interface QueryState {
  data?: MetricQueryResult
  error: unknown
  isPending: boolean
}

/** KPI tiles show whole units, as the design does; charts keep the site precision for full values. */
const KPI_PRECISION = 0
const RANGE_HINT = 'Nothing in this range.'
const TIME_CHART_HEIGHT = 160

/** The dashboard: date range, tiles, charts and the drill-down behind a picked number. All labels and formats come from the definition and the metrics. */
export function InsightsPage({ dashboard, reports, today }: Readonly<{ dashboard: DashboardDefinition; reports?: readonly DashboardDefinition[]; today: string }>) {
  // The page keeps its range and Compare when the report changes; the drill-down does not carry over.
  const saved = useSavedReports(today)
  const catalog = useCatalogRecords()
  const switchable = (reports?.length ?? 0) + saved.entries.length > 1
  const settings = useSiteSettings()
  const currency = settings.data?.currency ?? ''
  const precision = resolvePrecision(null, settings.data?.currency_precision)
  const metricList = useQuery({ queryKey: ['insights', 'metrics'], queryFn: fetchMetrics, staleTime: 60_000, retry: false })
  const metrics = useMemo(() => new Map<string, MetricSummary>((metricList.data ?? []).map((metric) => [metric.name, metric])), [metricList.data])
  // Today and Compare off until the person changes them; a dashboard's default_range picks the period.
  const [choice, setChoice] = useState<RangeChoice>(() => defaultRangeName(dashboard.default_range))
  const [range, setRange] = useState<DateRange>(() => defaultDateRange(defaultRangeName(dashboard.default_range), today))
  const [draft, setDraft] = useState({ from: range.from, to: range.to })
  const [drill, setDrill] = useState<DrillSelection | null>(null)
  const [madeOf, setMadeOf] = useState<MadeOfSelection | null>(null)
  const error = choice === 'custom' ? customRangeError(draft.from, draft.to) : null
  const invalid = error !== null
  // A drill belongs to the report it was opened from; another report shows none.
  const picked = drill?.dashboard === dashboard.name ? drill : null
  const label = (metric: string) => metrics.get(metric)?.label ?? metric
  // A time chart over one day shows the last seven days; a chart by a field keeps the range.
  const spans = dashboard.charts.map((chart) => (chart.by === 'time' ? chartSpan(range) : range))

  // The view the page shows goes to the store Ask Assistant reads: recorded as it opens, then on every change.
  const recordView = useInsightsViewStore((state) => state.setView)
  const [initialView, setInitialView] = useState(() => {
    recordView({ report: dashboard.name, range: choice, compare: range.compare })
    return true
  })

  const choose = (next: RangeChoice) => {
    if (initialView) setInitialView(false)
    recordView({ report: dashboard.name, range: next, compare: range.compare })
    setChoice(next)
    setDraft({ from: range.from, to: range.to })
    if (next !== 'custom') setRange(defaultDateRange(next, today, range.compare))
  }
  // Custom dates reach the query only when they are usable; until then the last good range stays and the message shows.
  const editDraft = (next: { from: string; to: string }) => {
    setDraft(next)
    if (customRangeError(next.from, next.to) === null) setRange({ ...next, granularity: granularityFor(next.from, next.to), compare: range.compare })
  }
  const toggleCompare = (compare: boolean) => {
    if (initialView) setInitialView(false)
    recordView({ report: dashboard.name, range: choice, compare })
    setRange({ ...range, compare })
  }

  const tileQueries = useQueries({
    queries: dashboard.tiles.map((tile) => ({
      queryKey: ['insights', 'tile', dashboard.name, tile.metric, range.from, range.to],
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchTile(tile, range, signal),
      staleTime: 30_000,
      retry: false,
    })),
  })
  const chartQueries = useQueries({
    queries: dashboard.charts.map((chart, index) => ({
      queryKey: ['insights', 'chart', dashboard.name, chart.id, spans[index]?.from, spans[index]?.to, spans[index]?.granularity, compareFor(range)],
      queryFn: ({ signal }: { signal: AbortSignal }) => queryMetrics(chartRequest(chart, spans[index] ?? range), signal),
      staleTime: 30_000,
      retry: false,
    })),
  })
  const asOf = asOfText([...tileQueries, ...chartQueries].map((query) => query.data?.asOf).find((value) => value !== undefined))
  const exportPending = [...tileQueries, ...chartQueries].some((query) => query.isPending)
  // The records behind a metric over the range, in the zone the Engine answered in.
  const recordsTarget = (metric: string, timeZone: string): DrillTarget => ({ heading: label(metric), rangeText: rangeTextOf(range.from, range.to), request: { metric, from: range.from, to: range.to }, unit: unitOf(metrics.get(metric)), timeZone })
  // A derived or ratio tile opens the parts it is made of; any other tile opens its records.
  const openTile = (tile: DashboardTile, timeZone: string) => {
    if (isDerived(metrics.get(tile.metric))) {
      setDrill(null)
      setMadeOf({ dashboard: dashboard.name, metric: tile.metric })
      return
    }
    setDrill({ dashboard: dashboard.name, target: recordsTarget(tile.metric, timeZone) })
  }
  const openPart = (part: MetricPart, timeZone: string) => {
    setMadeOf(null)
    setDrill({ dashboard: dashboard.name, target: recordsTarget(part.metric, timeZone) })
  }

  return (
    <Stack className="insights-print-root gap-4">
      <CardDescription className="insights-print-range">Reporting period: {range.from} to {range.to}{range.compare ? ' · Compared with previous period' : ''}</CardDescription>
      <InsightsHeader
        className="insights-print-toolbar"
        switcher={switchable && reports
          ? <InsightsPicker title={dashboard.label} titleClassName="insights-print-title" subLine={switcherSubLine(dashboard.name, reports, saved.entries)} currentKey={dashboard.name} reports={reports} saved={saved.entries} />
          : <CardTitle className="insights-print-title text-[20px] leading-7 font-bold">{dashboard.label}</CardTitle>}
        range={<InsightsRange choice={choice} draft={draft} error={error} compare={range.compare} onChoose={choose} onDraft={editDraft} onCompare={toggleCompare} />}
        actions={<DashboardExportActions dashboard={dashboard} tiles={tileQueries} charts={chartQueries} range={range} pending={exportPending} invalid={invalid} />}
      />
      {/* Two a row, four once the grid has room for four 200 px tiles: pinned tiles first, the dashboard's tiles after them. */}
      <Stack className={KPI_GRID_CONTAINER}>
      <Grid className={KPI_GRID_CLASS}>
        {/* Pinned tiles come first. A pin whose record type is not in the catalog is left out, as the Engine leaves out what the caller cannot read. */}
        {(dashboard.pinned ?? []).map((pin) => {
          const record = catalog.data?.find((item) => item.record_type === pin.question.record_type)
          if (!record) return null
          return <PinnedTile key={pin.id} dashboard={dashboard.name} pin={pin} record={record} today={today} currency={currency} canUnpin={saved.isAdmin} />
        })}
        {dashboard.tiles.map((tile, index) => (
          <TileView
            key={tile.metric}
            label={tileLabel(label(tile.metric), metrics.get(tile.metric), range)}
            metric={metrics.get(tile.metric)}
            query={tileQueries[index]}
            comparedWith={tileComparedWith(range)}
            disabled={invalid}
            currency={currency}
            precision={KPI_PRECISION}
            onDrill={() => { openTile(tile, tileQueries[index]?.data?.timeZone ?? '') }}
          />
        ))}
      </Grid>
      </Stack>
      <Grid className="desk:grid-cols-2 desk:items-start">
        {dashboard.charts.map((chart, index) => (
          <ChartPanel
            key={chart.id}
            chart={chart}
            metric={metrics.get(chart.metrics[0] ?? '')}
            summaries={metrics}
            query={chartQueries[index]}
            from={spans[index]?.from ?? range.from}
            to={spans[index]?.to ?? range.to}
            disabled={invalid}
            currency={currency}
            precision={precision}
            selected={picked?.chartId === chart.id ? (picked.key ?? null) : null}
            onPick={(key, target) => { setDrill({ target, dashboard: dashboard.name, chartId: chart.id, key }) }}
          />
        ))}
      </Grid>
      {asOf && <CardDescription className="text-xs text-ws-ink-3">{`Data as of ${asOf}`}</CardDescription>}
      {picked && <DrillPanel target={picked.target} onClose={() => { setDrill(null) }} />}
      <MadeOfOpen selection={madeOf} dashboard={dashboard.name} metrics={metrics} labelOf={label} currency={currency} range={range} onOpenPart={openPart} onClose={() => { setMadeOf(null) }} />
    </Stack>
  )
}

/** A derived or ratio metric: one made of parts, opened as its formula rather than its records. */
function isDerived(metric: MetricSummary | undefined): boolean {
  return (metric?.parts ?? []).length > 0
}

// The Made of panel for the derived tile it was opened from, over the page's range.
function MadeOfOpen({ selection, dashboard, metrics, labelOf, currency, range, onOpenPart, onClose }: Readonly<{ selection: MadeOfSelection | null; dashboard: string; metrics: Map<string, MetricSummary>; labelOf: (metric: string) => string; currency: string; range: DateRange; onOpenPart: (part: MetricPart, timeZone: string) => void; onClose: () => void }>) {
  // A panel belongs to the report it was opened from; another report shows none.
  const metric = selection?.dashboard === dashboard ? metrics.get(selection.metric) : undefined
  if (!selection || !metric) return null
  return (
    <MadeOfPanel
      metric={metric}
      labelOf={labelOf}
      format={(name, value) => valueText(value, metrics.get(name), currency, KPI_PRECISION)}
      from={range.from}
      to={range.to}
      rangeText={rangeTextOf(range.from, range.to)}
      onOpenPart={onOpenPart}
      onClose={onClose}
    />
  )
}

interface TileViewProps {
  label: string
  metric: MetricSummary | undefined
  query: QueryState
  /** What the change is compared with; none for a ratio. */
  comparedWith: string | undefined
  disabled: boolean
  currency: string
  precision: number
  onDrill: () => void
}

// The number a tile shows and the change from the period before, when the query has both.
function tileNumbers(query: QueryState, disabled: boolean): { value: string | null | undefined; previous: string | null | undefined } {
  if (disabled) return { value: undefined, previous: undefined }
  return { value: query.data?.rows[0]?.values[0], previous: query.data?.previous?.[0]?.values[0] }
}

// One number over the range with its change, always shown. Nothing to compare with draws a dash.
function TileView({ label, metric, query, comparedWith, disabled, currency, precision, onDrill }: Readonly<TileViewProps>) {
  const { value, previous } = tileNumbers(query, disabled)
  const unit = changeUnit(metric)
  const change = changeFor(value ?? null, previous, unit)
  const comparison = change === null ? { change: null } : { change, unit, comparedWith }
  return (
    <KpiTile
      label={label}
      value={disabled ? '—' : valueText(value, metric, currency, precision)}
      good={metric?.good === 'down' ? 'down' : 'up'}
      loading={query.isPending}
      onDrill={onDrill}
      {...comparison}
    />
  )
}

interface ChartPanelProps {
  chart: DashboardChart
  metric: MetricSummary | undefined
  summaries: Map<string, MetricSummary>
  query: QueryState
  from: string
  to: string
  disabled: boolean
  currency: string
  precision: number
  selected: string | null
  onPick: (key: string, target: DrillTarget) => void
}

// One chart panel: bars by time, ranked bars by a dimension, or a table of the rows.
function ChartPanel(props: Readonly<ChartPanelProps>) {
  const { chart } = props
  return (
    <Card>
      <CardHeader className="pt-3">
        <CardTitle className="text-base font-semibold">{chart.by === 'time' ? timeChartTitle(chart.title, timeChartGrain(chart, { from: props.from, to: props.to, granularity: granularityFor(props.from, props.to) })) : chart.title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ChartBody {...props} />
      </CardContent>
    </Card>
  )
}

// Failure, disabled range or the drawn chart. Reads the first metric of the chart.
function ChartBody(props: Readonly<ChartPanelProps>) {
  const { chart, query, disabled, summaries, currency, precision } = props
  if (disabled) return <EmptyState title={`No ${chart.title.toLowerCase()} to show`} text="Fix the dates above." />
  if (query.error) return <Alert tone="danger" summary={plainEngineError(query.error, 'This chart could not load.')} />
  if (chart.kind === 'table') return <ChartTable rows={query.data?.rows ?? []} metrics={chart.metrics} summaries={summaries} currency={currency} precision={precision} />
  return chart.by === 'time' ? <TimeChart {...props} /> : <GroupChart {...props} />
}

// Bars by day, week or month; a bar drills to its day when the chart allows it.
function TimeChart({ chart, query, selected, currency, precision, onPick, metric }: Readonly<ChartPanelProps>) {
  const bars = timeBars(query.data?.rows ?? [], query.data?.previous, 0)
  const pick = (position: number) => {
    const bar = bars.at(position)
    if (!bar) return
    const day = barDrill(bar.date)
    onPick(bar.date, { heading: `${chart.title} on ${dayOf(bar.date)}`, rangeText: rangeTextOf(day.from, day.to), request: { metric: chart.metrics[0] ?? '', ...day }, unit: unitOf(metric), timeZone: query.data?.timeZone ?? '' })
  }
  if (!query.isPending && bars.every((bar) => bar.value === 0)) return <EmptyState title={`No ${chart.title.toLowerCase()} to show`} text={RANGE_HINT} />
  return (
    <BarChart
      label={chart.title}
      data={bars}
      currency={currency}
      precision={precision}
      unit={unitOf(metric)}
      loading={query.isPending}
      selectedIndex={selectedPosition(bars, selected)}
      height={TIME_CHART_HEIGHT}
      onSelect={chart.drill === true ? pick : undefined}
      empty={<EmptyState title={`No ${(metric?.label ?? chart.title).toLowerCase()} to show`} text={RANGE_HINT} framed={false} />}
    />
  )
}

// Ranked bars by a dimension, the Other group last; a group drills to its records.
function GroupChart({ chart, query, from, to, selected, currency, precision, onPick, metric }: Readonly<ChartPanelProps>) {
  const rows = query.data?.rows ?? []
  if (!query.isPending && chartIsEmpty(rows.map((row) => row.values[0]))) return <EmptyState title={`No ${chart.title.toLowerCase()} to show`} text={RANGE_HINT} />
  const pick = (key: string) => {
    const row = rows.find((item) => item.group.join('|') === key)
    if (key === OTHER_GROUP || !row) return
    onPick(key, { heading: `${chart.title}: ${groupLabel(row)}`, rangeText: rangeTextOf(from, to), request: { metric: chart.metrics[0] ?? '', from, to, group: { [chart.by]: key } }, unit: unitOf(metric), timeZone: query.data?.timeZone ?? '' })
  }
  return (
    <RankedBars
      label={chart.title}
      rows={rankedRows(rows, 0)}
      currency={currency}
      precision={precision}
      unit={unitOf(metric)}
      loading={query.isPending}
      selectedKey={selected}
      onSelect={chart.drill === true ? pick : undefined}
    />
  )
}

/** Money for currency metrics; every other format is a plain count. */
function unitOf(metric: MetricSummary | undefined): ValueUnit {
  return metric?.format === 'currency' ? 'money' : 'count'
}

function selectedPosition(bars: readonly { date: string }[], selected: string | null): number | null {
  const position = bars.findIndex((bar) => bar.date === selected)
  return position === -1 ? null : position
}

function dayOf(bucket: string): string {
  const date = parseDateValue(bucket.slice(0, 10), 'date')
  return date ? dayText(date) : bucket
}

function ChartTable({ rows, metrics, summaries, currency, precision }: Readonly<{ rows: MetricQueryResult['rows']; metrics: string[]; summaries: Map<string, MetricSummary>; currency: string; precision: number }>) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Group</TableHead>
          {metrics.map((metric) => <TableHead key={metric}>{summaries.get(metric)?.label ?? metric}</TableHead>)}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={`${row.bucket}-${row.group.join('|')}`}>
            <TableCell>{groupLabel(row)}</TableCell>
            {metrics.map((metric, position) => (
              <TableCell key={metric} className="tabular-nums">
                {valueText(row.values[position], summaries.get(metric), currency, precision)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

// One tile's read: its value over the range, and the value it is compared with. A single day compares with the same
// weekday last week, read as a second range; other ranges take the Engine's period before. When the Engine's week_before
// compare mode lands, replace the second read with it here.
async function fetchTile(tile: DashboardTile, range: DateRange, signal: AbortSignal): Promise<MetricQueryResult> {
  if (spanDays(range.from, range.to) !== 1) return queryMetrics(tileRequest(tile, range, true), signal)
  const [now, before] = await Promise.all([queryMetrics(tileRequest(tile, range, false), signal), queryMetrics(tileRequest(tile, weekBefore(range), false), signal)])
  return { ...now, previous: before.rows }
}
