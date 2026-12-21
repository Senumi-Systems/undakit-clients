import { Button } from '@/components/ui/button'
import { Cluster } from '@/components/ui/stack'
import type { DashboardDefinition } from '@/lib/api/insights'
import type { DateRange } from '@/components/ui/date-range-model'
import { dashboardCsvOf, downloadDashboardCsv, type ExportQuery } from './dashboard-export'
import { EmailDashboardReport } from './EmailDashboardReport'

interface DashboardExportActionsProps {
  readonly dashboard: DashboardDefinition
  readonly tiles: readonly ExportQuery[]
  readonly charts: readonly ExportQuery[]
  readonly range: DateRange
  readonly pending: boolean
  readonly invalid: boolean
}

export function DashboardExportActions({ dashboard, tiles, charts, range, pending, invalid }: Readonly<DashboardExportActionsProps>) {
  const csv = dashboardCsvOf(dashboard, tiles, charts, range)
  const disabled = pending || invalid
  const period = `${range.from} to ${range.to}${range.compare ? ' (with previous period comparison)' : ''}`
  const downloadCSV = () => {
    const fileName = `${dashboard.name.replace(/[^A-Za-z0-9_-]+/gu, '_')}_${range.from}_${range.to}.csv`
    downloadDashboardCsv(fileName, csv)
  }
  const printPDF = () => { window.print() }

  return <Cluster className="gap-2">
    <EmailDashboardReport title={dashboard.label} period={period} csv={csv} disabled={disabled} />
    <Button type="button" variant="secondary" disabled={disabled} onClick={printPDF} aria-label="Export dashboard as PDF. Choose Save as PDF in the print dialog.">Export PDF</Button>
    <Button type="button" variant="outline" disabled={disabled} onClick={downloadCSV}>Export CSV</Button>
  </Cluster>
}
