import { describeRowError, linkRowKind, type ImportMapping, type ImportReport } from '@/lib/api/csv-import'

/** Summary plus per-row errors (row number, field, message) for a dry-run or applied import. */
export function ImportReportView({ report, mapping }: { report: ImportReport; mapping?: ImportMapping }) {
  const errors = report.rows.filter((r) => !r.ok)
  const sample = report.rows.filter((r) => r.ok).slice(0, 5)
  return (
    <div className="space-y-2 text-sm">
      <p role="status">
        {report.dry_run ? 'Dry run' : 'Imported'}: {report.total} rows, {report.succeeded} {report.dry_run ? 'valid' : 'created'}, {report.failed} {report.dry_run ? 'with errors' : 'failed'}.
      </p>
      {errors.length > 0 && (
        <ul aria-label="Row errors" className="max-h-48 overflow-auto rounded-md border p-2 text-destructive">
          {errors.map((r) => (
            <li key={r.row}>Row {r.row}{r.error?.details?.field && !linkRowKind(r) ? `, ${r.error.details.field}` : ''}: {describeRowError(r, mapping)}</li>
          ))}
        </ul>
      )}
      {sample.length > 0 && <p className="text-muted-foreground">Valid rows (sample): {sample.map((r) => r.row).join(', ')}{report.succeeded > sample.length ? ', ...' : ''}</p>}
    </div>
  )
}
