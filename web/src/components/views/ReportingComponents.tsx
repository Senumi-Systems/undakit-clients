import type { ViewComponentProps } from './registry'
import { Button } from './StudioPrimitives'
import { formatCurrency, useSiteSettings } from '@/lib/site-settings'
import { formatDisplayNumber } from '@/lib/formatters'
import { MetricTile } from '@/components/dashboard/MetricTile'

export function QuerySummary(props: ViewComponentProps) {
  const query = props.config.bindings || {}
  return <div className="uk-card uk-card-default uk-card-small uk-padding-small" data-testid="query-summary">
    <div className="uk-text-meta uk-text-uppercase">Question answered</div>
    <p className="uk-margin-small-top uk-text-small">{query.summary || props.config.label || 'This report is based on the selected Undakit data.'}</p>
  </div>
}

export function DataProvenance(props: ViewComponentProps) {
  return <div className="uk-text-meta uk-flex uk-flex-wrap uk-flex-middle gap-3" data-uk-grid>
    <span>Source: <strong>{props.config.source_doctype || props.config.bindings?.resource || 'Undakit data'}</strong></span>
    <span aria-label="Data refresh status">Updated {props.config.bindings?.updated_at || 'just now'}</span>
  </div>
}

export function DataQuality(props: ViewComponentProps) {
  const rows = Array.isArray(props.data?.data) ? props.data.data : []
  const missing = rows.reduce((total: number, row: Record<string, unknown>) => total + Object.values(row).filter((value) => value == null || value === '').length, 0)
  if (!missing) return null
  return <div className="uk-alert-warning uk-text-small" role="status"><strong>Data quality:</strong> {missing} missing value{missing === 1 ? '' : 's'} found in this result.</div>
}

export function ComparisonMetric(props: ViewComponentProps) {
  const { data: settings } = useSiteSettings()
  const current = Number(props.data?.current ?? 0)
  const previous = Number(props.data?.previous ?? 0)
  const change = previous ? ((current - previous) / previous) * 100 : 0
  const format = props.config.bindings?.format === 'currency'
    ? (value: number) => formatCurrency(value, settings?.currency || 'KES')
    : (value: number) => formatDisplayNumber(value)
  return <MetricTile label={props.config.label || 'Comparison'} value={format(current)} note={`${change >= 0 ? '+' : ''}${change.toFixed(1)}% on previous period`} tone={change >= 0 ? 'up' : 'down'} />
}

export function RefreshState(props: ViewComponentProps) {
  return <Button type="button" variant="outline" size="sm" onClick={() => props.onAction('refresh', { resource: props.config.source_doctype })} aria-label="Refresh report">Refresh data</Button>
}
