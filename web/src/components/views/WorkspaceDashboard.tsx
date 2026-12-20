import type { ViewComponentProps } from './registry'
import { ChartRow, MetricRow } from '@/components/dashboard/DashboardLayout'
import { groupDashboardChildren } from '@/components/dashboard/dashboard-rows'

/**
 * WorkspaceDashboard is a dashboard variant for workspace pages.
 * Shows key metrics relevant to the workspace's source doctype.
 * Metric tiles in one row, charts beside insights, anything else below.
 */
export default function WorkspaceDashboard(props: ViewComponentProps) {
  const { config } = props
  const { metrics, charts, other } = groupDashboardChildren(props.children, config.components)
  const label = config.label || 'Metrics'

  return (
    <div>
      {config.label && (
        <div className="mb-3.5">
          <h3 className="text-lg font-semibold text-ws-ink">{config.label}</h3>
          {config.bindings?.subtitle && (
            <p className="mt-1 text-sm text-ws-ink-3">{config.bindings.subtitle}</p>
          )}
        </div>
      )}
      <div className="flex flex-col gap-2">
        {metrics.length > 0 && <MetricRow label={label}>{metrics}</MetricRow>}
        {charts.length > 0 && <ChartRow>{charts}</ChartRow>}
        {other.length > 0 && <div className="flex flex-col gap-2">{other}</div>}
      </div>
    </div>
  )
}
