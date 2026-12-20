import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import type { ImportReport } from '@/lib/api/csv-import'

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/** While the Engine writes the rows. It does not report progress, so the bar only shows that work is running. */
export function ImportRunning({ rows }: { rows: number }) {
  return (
    <Progress
      label={`Importing ${plural(rows, 'row', 'rows')}`}
      value={0}
      indeterminate
      note="This can take a while for a large file. Keep this page open until it finishes."
    />
  )
}

/** Counts from the Engine's apply report. It does not say which rows were added and which updated. */
export function ImportDone({ report, onAgain }: { report: ImportReport; onAgain: () => void }) {
  return (
    <div role="status" className="flex flex-col gap-3 rounded-ws-card bg-ws-success-tint p-4">
      <strong className="text-base text-ws-success-ink">{plural(report.succeeded, 'row', 'rows')} imported</strong>
      {report.failed > 0 && <p className="m-0 text-sm text-ws-ink-2">{plural(report.failed, 'row was', 'rows were')} left out. The reason for each is listed below.</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={onAgain}>Import another file</Button>
      </div>
      {/* TODO(design-data): "Undo this import" needs an Engine call that removes the rows one import added. The Engine has none, so there is no undo. */}
    </div>
  )
}
