import { CheckCircle2, CircleAlert, Clock3 } from 'lucide-react'
import type { OperationReceipt } from '@/generated/engine-v2'
import { formatCurrency } from '@/lib/site-settings'
import { formatDisplayDate } from '@/lib/formatters'
import { operationOutput, operationTotal } from '@/lib/operation-output'
import { humanize } from '@/lib/published-form'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { PrintAction } from '../PrintAction'
import { Accordion } from '@/components/ui/accordion'

const REFERENCE_KEYS = ['name', 'reference', 'id', 'number', 'document_number']
const MONEY_KEY = /(^|_)(amount|debit|credit|price|total|cost|balance|paid|tax|refund)(_|$)/i
const DECIMAL = /^-?\d+(\.\d+)?$/

export function receiptReference(output: unknown): string {
  if (!output || typeof output !== 'object' || Array.isArray(output)) return ''
  const record = output as Record<string, unknown>
  const key = REFERENCE_KEYS.find((candidate) => typeof record[candidate] === 'string' && record[candidate])
    ?? Object.keys(record).find((candidate) => /(_id|_number|_ref)$/.test(candidate) && typeof record[candidate] === 'string')
  return key ? String(record[key]) : ''
}

function summaryRows(output: unknown, currency: string): Array<[string, string]> {
  if (!output || typeof output !== 'object' || Array.isArray(output)) return []
  return Object.entries(output as Record<string, unknown>)
    .filter(([, value]) => value !== null && value !== undefined && typeof value !== 'object')
    .slice(0, 6)
    .map(([key, value]) => {
      if (MONEY_KEY.test(key) && (typeof value === 'number' || (typeof value === 'string' && DECIMAL.test(value.trim())))) return [humanize(key), formatCurrency(value, currency)]
      if (typeof value === 'string') return [humanize(key), formatDisplayDate(value, key) ?? value]
      return [humanize(key), String(value)]
    })
}

const TONE = {
  completed: { label: 'Completed', icon: CheckCircle2, className: 'border-emerald-600/30 bg-emerald-600/5 text-emerald-800 dark:text-emerald-300' },
  pending: { label: 'In progress', icon: Clock3, className: 'border-amber-500/40 bg-amber-500/5 text-amber-800 dark:text-amber-300' },
  failed: { label: 'Not completed', icon: CircleAlert, className: 'border-destructive/40 bg-destructive/5 text-destructive' },
}

export function ReceiptSummary({ receipt, title, currency, totalOutput, printable, onViewRecord, onStartAnother }: {
  receipt: OperationReceipt
  /** Print format name for this operation; omit to hide the print action. */
  printable?: boolean
  title: string
  currency: string
  /** line_entry.total_output: name of the computed total in the operation output. */
  totalOutput?: string
  onViewRecord?: (reference: string) => void
  onStartAnother?: () => void
}) {
  const tone = receipt.status === 'completed' ? TONE.completed : receipt.status === 'accepted' || receipt.status === 'running' ? TONE.pending : TONE.failed
  const output = receipt.status === 'completed' ? operationOutput(receipt.output) : undefined
  const total = operationTotal(output, totalOutput)
  const reference = receiptReference(output)
  const rows = summaryRows(output, currency).filter(([label]) => total === undefined || label !== humanize(totalOutput ?? ''))
  const Icon = tone.icon
  const failure = 'error' in receipt ? receipt.error?.message : ''
  return (
    <section className={cn('space-y-3 rounded-xl border p-4', tone.className)} role="status" aria-live="polite">
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-medium">{title}: {tone.label.toLowerCase()}{reference ? ` · ${reference}` : ''}</p>
          {failure && <p className="mt-1 text-sm">{failure}</p>}
          {tone === TONE.pending && <p className="mt-1 text-sm">The module accepted this action and is still processing it. Check again shortly.</p>}
        </div>
      </div>
      {total !== undefined && (
        <p className="flex justify-between text-base font-semibold tabular-nums"><span>{humanize(totalOutput ?? 'total')}</span><span>{formatCurrency(total, currency)}</span></p>
      )}
      {rows.length > 0 && (
        <dl className="grid gap-x-6 gap-y-2 text-sm text-foreground sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 border-b border-border/60 pb-1">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="truncate font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="flex flex-wrap gap-2">
        {reference && onViewRecord && <Button size="sm" onClick={() => onViewRecord(reference)}>View record</Button>}
        {onStartAnother && <Button size="sm" variant="outline" onClick={onStartAnother}>Start another</Button>}
      </div>
      {printable && receipt.status === 'completed' && (
        <PrintAction label="Print receipt" subject={{ operationRef: receipt.operation_ref, executionId: receipt.execution_id }} />
      )}
      <Accordion summary="Technical details" className="text-xs text-foreground">
        <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-muted p-3">{JSON.stringify(receipt, null, 2)}</pre>
      </Accordion>
    </section>
  )
}
