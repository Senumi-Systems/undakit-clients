import type { ViewComponentProps } from './registry'
import { formatDisplayNumber } from '@/lib/formatters'
import { MetricTile, type MetricTone } from '@/components/dashboard/MetricTile'

const trendNote: Record<string, string> = { up: 'Up', down: 'Down', flat: 'No change' }

/**
 * MetricCard displays a single KPI metric with an optional trend indicator.
 * Uses resource data supplied by the PageManifest renderer.
 */
export default function MetricCard(props: ViewComponentProps) {
  const { config, data: manifestData, isLoading: manifestLoading } = props
  const label = config.label || config.bindings?.title || 'Metric'

  if (manifestLoading) {
    return <MetricTile label={label} value="" loading />
  }

  if (!manifestData) {
    return (
      <div className="rounded-ws-card border border-dashed border-ws-line-control bg-ws-paper p-3.5" role="status">
        <p className="text-xs text-ws-ink-3">{config.label || 'Metric'}</p>
        <p className="mt-2 text-sm font-medium text-ws-red-ink">Metric needs a data source</p>
        <p className="mt-1 text-xs text-ws-ink-3">Bind this card to a PageManifest resource.</p>
      </div>
    )
  }

  const rows = Array.isArray(manifestData?.data) ? manifestData.data : []
  const count = summarizeRows(rows, config.bindings, manifestData?.meta)
  const trend = config.bindings?.trend
  const tone: MetricTone = trend === 'up' || trend === 'down' ? trend : 'neutral'
  // TODO(design): the design shows a comparison sentence ("Up 9% on last Monday"); metric_card has no comparison binding.
  const note = trend ? trendNote[trend] : undefined
  // TODO(design): link to the filtered records once the list route accepts a filter.

  return <MetricTile label={label} value={formatDisplayNumber(count)} note={note} tone={tone} doctype={config.source_doctype || undefined} />
}

export function summarizeRows(rows: Array<Record<string, unknown>>, bindings?: Record<string, string>, meta?: Record<string, unknown>): number {
  const filtered = bindings?.filter_field
    ? rows.filter((row) => String(row[bindings.filter_field!] ?? '') === String(bindings.filter_value ?? ''))
    : rows

  if (bindings?.metric === 'sum' && bindings.value_field) {
    return filtered.reduce((total, row) => total + Number(row[bindings.value_field!] ?? 0), 0)
  }

  if (bindings?.metric === 'count' && !bindings.filter_field && typeof meta?.total === 'number') {
    return meta.total
  }

  return filtered.length
}
