import type { Field } from '@/types/undakit'
import type { ImportMapping, ImportReport } from '@/lib/api/csv-import'
import { describeRowError } from '@/lib/api/csv-import'
import { Button } from '@/components/ui/button'
import { RadioGroup } from '@/components/ui/radio-group'
import { cn } from '@/lib/utils'

export type DuplicateRule = 'add' | 'update'

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/** Problem rows first, then the valid sample the Engine returns. Nothing is saved until Import. */
export function ImportRowCheck({ report, mapping, keyField, duplicate, onDuplicateChange, onBack, onImport, busy }: {
  report: ImportReport
  mapping: ImportMapping
  keyField?: Field
  duplicate: DuplicateRule
  onDuplicateChange: (rule: DuplicateRule) => void
  onBack: () => void
  onImport: () => void
  busy: boolean
}) {
  const rows = [...report.rows.filter((r) => !r.ok), ...report.rows.filter((r) => r.ok)]
  const sampled = report.rows.some((r) => r.ok) && report.succeeded > report.rows.filter((r) => r.ok).length
  const keyLabel = keyField ? (keyField.label || keyField.fieldname) : ''
  // TODO(design-data): the design also offers "Leave it as it is" (skip). The Engine has no skip rule: an update run only updates matches.
  const options = [
    { value: 'add', label: 'Add it as a new record' },
    { value: 'update', label: "Update it with what's in the file", disabled: !keyField, hint: keyField ? undefined : 'Map a unique field, such as a phone number, to match duplicates.' },
  ]
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile label="Rows" value={report.total} />
        <Tile label="Valid" value={report.succeeded} />
        <Tile label="Have problems" value={report.failed} tone={report.failed > 0 ? 'text-ws-red-ink' : undefined} />
      </div>
      <div className="overflow-x-auto rounded-ws-card border">
        <p className="m-0 border-b p-2.5 text-[13px] text-ws-ink-3">Rows with a problem first. Nothing is saved until you press Import.</p>
        <table className="w-full text-sm">
          <thead className="text-xs text-ws-ink-3">
            <tr><th scope="col" className="p-2.5 text-left font-semibold">Row</th><th scope="col" className="p-2.5 text-left font-semibold">Result</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.row} className={cn('border-t', r.ok ? '' : 'bg-ws-red-wash')}>
                <td className="p-2.5 font-semibold tabular-nums">{r.row}</td>
                <td className={cn('p-2.5 font-semibold', r.ok ? 'text-ws-ink-3' : 'text-ws-red-ink')}>{r.ok ? 'Ready' : describeRowError(r, mapping)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {sampled && <p className="m-0 border-t p-2.5 text-[13px] text-ws-ink-3">Showing the problem rows and the first valid rows.</p>}
      </div>
      {/* TODO(design-data): the design lists name, phone and group per row and a problem file to download. The Engine returns row numbers and messages only. */}
      <RadioGroup
        legend={keyLabel ? `When a record with the same ${keyLabel} already exists` : 'When a record already exists'}
        options={options}
        value={duplicate}
        onValueChange={(value) => onDuplicateChange(value as DuplicateRule)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={onBack} disabled={busy}>Back</Button>
        <Button type="button" onClick={onImport} disabled={busy || report.succeeded === 0}>
          {report.failed > 0 ? `Import ${plural(report.succeeded, 'row', 'rows')}, leave out ${report.failed}` : `Import ${plural(report.succeeded, 'row', 'rows')}`}
        </Button>
      </div>
    </div>
  )
}

function Tile({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-ws-card border p-3">
      <span className="block text-xs text-ws-ink-3">{label}</span>
      <strong className={cn('block text-xl font-bold tabular-nums', tone)}>{value}</strong>
    </div>
  )
}
