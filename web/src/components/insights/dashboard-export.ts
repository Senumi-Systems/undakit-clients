import type { DashboardChart, DashboardDefinition, MetricQueryResult } from '@/lib/api/insights'

export interface ExportQuery {
  data?: MetricQueryResult
}

export function downloadDashboardCsv(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => { URL.revokeObjectURL(url) }, 1000)
}

export function dashboardCsvOf(dashboard: DashboardDefinition, tiles: readonly ExportQuery[], charts: readonly ExportQuery[], range: { from: string; to: string }): string {
  const header = ['Dashboard', 'Section', 'Metric', 'Period', 'Group', 'Value', 'Previous', 'From', 'To']
  const rows: string[][] = []
  dashboard.tiles.forEach((tile, index) => {
    const query = tiles[index]?.data
    const current = query?.rows[0]?.values[0]
    if (current === undefined) return
    rows.push([dashboard.label, 'Tile', tile.metric, range.from === range.to ? range.from : `${range.from} to ${range.to}`, '', current ?? '', query?.previous?.[0]?.values[0] ?? '', range.from, range.to])
  })
  dashboard.charts.forEach((chart, index) => {
    appendChartRows({ rows, dashboard, chart, result: charts[index]?.data, range })
  })
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')
}

function appendChartRows({ rows, dashboard, chart, result, range }: { rows: string[][]; dashboard: DashboardDefinition; chart: DashboardChart; result: MetricQueryResult | undefined; range: { from: string; to: string } }) {
  if (!result) return
  result.rows.forEach((row, rowIndex) => {
    result.metrics.forEach((metric, metricIndex) => {
      if (metricIndex >= row.values.length) return
      const value = row.values[metricIndex]
      const previous = result.previous?.[rowIndex]?.values[metricIndex]
      rows.push([dashboard.label, chart.title, metric, row.bucket, (row.labels ?? row.group).join(' / '), value ?? '', previous ?? '', range.from, range.to])
    })
  })
}

function csvCell(value: string): string {
  const safe = /^\s*[=+@-]/u.test(value) ? `'${value}` : value
  return /[",\r\n]/u.test(safe) ? `"${safe.replace(/"/gu, '""')}"` : safe
}
