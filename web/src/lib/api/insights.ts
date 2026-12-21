import { api } from './client'
import type { DashboardPin } from './explore'

// Wire types of the Engine's dashboards and metrics API (contract/dashboards.go, contract/metrics.go).

export interface DashboardTile {
  metric: string
  compare?: string
}

export interface DashboardChart {
  id: string
  title: string
  kind: 'bar' | 'line' | 'table' | (string & {})
  metrics: string[]
  /** "time" or a dimension name. */
  by: string
  grain?: string
  top?: number
  compare?: string
  drill?: boolean
}

export interface DashboardDefinition {
  name: string
  label: string
  description?: string
  /** The pack the dashboard comes from, when the Engine gives it. */
  pack?: string
  default_range: string
  /** The caller's pinned tiles, shown first. Null when the dashboard has none. */
  pinned?: DashboardPin[] | null
  tiles: DashboardTile[]
  charts: DashboardChart[]
}

export interface DashboardExportJob {
  id: string
  status: string
  recipient: string
  error_code?: string
  created_at: string
  updated_at: string
}

export function createDashboardExport(request: { title: string; period: string; csv: string; recipient: string }): Promise<DashboardExportJob> {
  return api.post<DashboardExportJob>('/api/v1/reports/export', request)
}

export function fetchDashboardExport(id: string): Promise<DashboardExportJob> {
  return api.get<DashboardExportJob>(`/api/v1/reports/export/${encodeURIComponent(id)}`)
}

/** One metric a derived or ratio metric is made of: its sign in a sum or difference, or its role in a ratio. */
export interface MetricPart {
  metric: string
  /** "+" or "-" for a term of a sum or difference. */
  sign?: '+' | '-' | (string & {})
  /** "numerator" or "denominator" for a ratio. */
  role?: 'numerator' | 'denominator' | (string & {})
}

export interface MetricSummary {
  name: string
  label: string
  type: string
  format?: 'currency' | 'number' | 'percent' | (string & {})
  good?: 'up' | 'down' | (string & {})
  description?: string
  verified: boolean
  /** The metrics a derived or ratio metric is made of, in formula order. A simple metric has none. */
  parts?: MetricPart[]
}

export interface MetricFilter {
  field: string
  op: string
  value: unknown
}

export interface MetricQueryRequest {
  metrics: string[]
  dimensions?: string[]
  filters?: MetricFilter[]
  from: string
  to: string
  grain: 'day' | 'week' | 'month' | 'range'
  compare?: string
  top?: number
}

/** A decimal string, or null when the metric has no value for the bucket. */
export type MetricValue = string | null

export interface MetricRow {
  bucket: string
  group: string[]
  label?: string
  /** The title of each grouped record, in the order of the request's dimensions. */
  labels?: string[]
  values: MetricValue[]
}

export interface MetricQueryResult {
  metrics: string[]
  dimensions: string[]
  rows: MetricRow[]
  previous?: MetricRow[]
  /** meta.as_of from the Engine: when the figures were read. */
  asOf?: string
  /** meta.time_zone from the Engine: the shop's business zone, in which record times are shown. */
  timeZone?: string
}

/** A drill names one saved metric, or one unsaved measure (Explore), and the records behind one group or range. */
export interface MetricDrillRequest {
  metric?: string
  measure?: { record_type: string; agg: string; field?: string; filters?: MetricFilter[] }
  from: string
  to: string
  group?: Record<string, string>
  cursor?: string
}

export interface MetricDrillRecord {
  name: string
  title: string
  occurred_at: string
  value: string
}

/** One page of the records behind a number. Total is what the records add up to; next_cursor is empty on the last page. */
export interface MetricDrillResult {
  doctype: string
  filters: MetricFilter[]
  list_openable: boolean
  total: string
  rows: MetricDrillRecord[]
  next_cursor?: string
}

export function fetchDashboards(): Promise<DashboardDefinition[]> {
  return api.get<DashboardDefinition[]>('/api/v1/dashboards')
}

export function fetchMetrics(): Promise<MetricSummary[]> {
  return api.get<MetricSummary[]>('/api/v1/metrics')
}

export async function queryMetrics(request: MetricQueryRequest, signal?: AbortSignal): Promise<MetricQueryResult> {
  const envelope = await api.postEnvelope('/api/v1/metrics/query', request, signal)
  return { ...(envelope.data as MetricQueryResult), asOf: envelope.meta?.as_of, timeZone: envelope.meta?.time_zone }
}

export function drillMetric(request: MetricDrillRequest, signal?: AbortSignal): Promise<MetricDrillResult> {
  return api.post<MetricDrillResult>('/api/v1/metrics/drill', request, signal)
}
