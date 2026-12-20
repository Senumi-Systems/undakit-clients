import { ChevronDown } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { formatDisplayNumber } from '@/lib/formatters'
import { cn } from '@/lib/utils'

export interface BreakdownRow {
  label: string
  value: unknown
  sign?: '+' | '−'
}

/** The cash card on the difference step: expected, counted and difference, with the expected-cash breakdown behind a details toggle. */
export function CashDifferenceCard({ expected, counted, variance, breakdown }: {
  expected: unknown
  counted: string
  variance: number
  breakdown?: BreakdownRow[]
}) {
  const off = variance !== 0
  const sign = variance < 0 ? '−' : variance > 0 ? '+' : ''
  const tag = variance < 0 ? 'Short' : variance > 0 ? 'Over' : 'Matches'
  return (
    <section aria-label="Cash" className={cn('space-y-3 rounded-xl border bg-ws-paper p-4', off ? 'border-ws-amber-ink' : 'border-ws-line')}>
      <div className="flex items-center justify-between">
        <strong className="text-base font-bold text-ws-ink">Cash</strong>
        <Badge tone={off ? 'warning' : 'success'} className="h-[26px] px-2.5 text-xs font-bold">{tag}</Badge>
      </div>
      <dl className="grid grid-cols-3 gap-2">
        <div><dt className="text-xs text-ws-ink-3">Expected</dt><dd className="text-base font-semibold tabular-nums">{formatDisplayNumber(expected)}</dd></div>
        <div><dt className="text-xs text-ws-ink-3">Counted</dt><dd className="text-base font-semibold tabular-nums">{formatDisplayNumber(counted)}</dd></div>
        <div>
          <dt className="text-xs text-ws-ink-3">Difference</dt>
          <dd data-testid="difference" className={cn('text-base font-bold tabular-nums', off ? 'text-ws-amber-ink' : 'text-ws-success-ink')}>
            {off ? `${sign} ${formatDisplayNumber(Math.abs(variance))}` : '0'}
          </dd>
        </div>
      </dl>
      {breakdown && (
        <details className="text-sm">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold text-ws-ink">
            How the till works out expected cash
            <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
          </summary>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 pt-1 text-ws-ink-2">
            {breakdown.map((row) => (
              <div key={row.label} className="contents">
                <dt>{row.label}</dt>
                <dd className="text-right tabular-nums">{row.sign ? `${row.sign} ` : ''}{formatDisplayNumber(row.value)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </section>
  )
}
