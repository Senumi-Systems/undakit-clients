import type { ViewComponentProps } from './registry'
import { ChartRow, MetricRow } from '@/components/dashboard/DashboardLayout'
import { groupDashboardChildren } from '@/components/dashboard/dashboard-rows'

/**
 * DashboardGrid lays out its child metrics, charts and panels: metric tiles in one row, charts
 * beside insights, anything else below.
 */
export default function DashboardGrid(props: ViewComponentProps) {
  const { metrics, charts, other } = groupDashboardChildren(props.children, props.config.components)
  const label = props.config.label || 'Metrics'
  return (
    <div>
      {props.config.label && (
        <h3 className="mb-3.5 text-lg font-semibold text-ws-ink">{props.config.label}</h3>
      )}
      <div className="flex flex-col gap-2">
        {metrics.length > 0 && <MetricRow label={label}>{metrics}</MetricRow>}
        {charts.length > 0 && <ChartRow>{charts}</ChartRow>}
        {other.length > 0 && <div className="flex flex-col gap-2">{other}</div>}
      </div>
    </div>
  )
}
