import type { ViewComponentProps } from './registry'
import { FrankenChart, type FrankenChartSeries } from '@/components/charts/FrankenChart'
import { BarChart } from '@/components/dashboard/BarChart'
import { EmptyPanel } from '@/components/dashboard/EmptyPanel'
import { formatChartCategory } from '@/lib/formatters'

const frame = 'p-3.5 rounded-ws-card bg-ws-paper border border-ws-line'

/** Chart card: the designed bar chart, or the Franken line and donut charts inside the same frame. */
export default function ChartView(props: ViewComponentProps) {
  const { data, config, isLoading } = props
  if (isLoading) return <span data-skel className="block h-[150px] w-full" aria-busy="true" />
  const chartData = (data?.data || []) as Array<Record<string, unknown>>
  if (chartData.length === 0) {
    return <EmptyPanel title="No data yet" hint="The chart fills in when there are records." />
  }
  const chartType = String(config.bindings?.chart_type || 'bar')
  const kind = chartType === 'pie' ? 'donut' : chartType
  // Bars label their own axis (weekday or day for ISO dates), so they get the raw names; lines and donuts get display dates.
  const categories = chartData.map((row) => (kind === 'bar' ? String(row.name ?? '—') : formatChartCategory(row.name, 'name')))
  const values = chartData.map((row) => {
    const value = Number(row.value)
    return Number.isFinite(value) ? value : null
  })
  const label = config.label || 'Chart'
  const seriesType: FrankenChartSeries['type'] = kind === 'donut' ? 'bar' : (kind as 'line' | 'area')
  return (
    <div className={frame}>
      <div className="flex justify-between text-[13px]">
        <strong>{label}</strong>
        {/* TODO(design): period label needs a chart binding */}
      </div>
      <div className="mt-2">
        {kind === 'bar' ? (
          <BarChart label={label} categories={categories} values={values} />
        ) : (
          <FrankenChart type={kind as 'line' | 'area' | 'donut'} categories={categories} series={[{ name: label, data: values, type: seriesType }]} />
        )}
      </div>
    </div>
  )
}
