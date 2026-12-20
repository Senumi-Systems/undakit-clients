import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatDisplayNumber } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import { CloseSteps } from './CloseSteps'

/** The cash check on the Z step: the server variance (or the local one until it loads), with the reason and the cash split. */
export interface ZCash {
  kind: 'over' | 'short' | 'exact'
  amount: string
  expected: unknown
  counted: string
  reason: string
  left: string
  safe: number
}

/** The Z report step: the closed shift's times, the cash check card, and Done to the till-closed screen. */
export function CloseZReport({ opened, closed, cashier, cash, currency, checking, failed, onRetry, onDone }: {
  opened: string
  closed: string
  cashier?: string
  cash: ZCash
  currency: string
  checking: boolean
  failed: boolean
  onRetry: () => void
  onDone: () => void
}) {
  const title = cash.kind === 'short' ? 'Cash short' : cash.kind === 'over' ? 'Cash over' : 'Cash matches'
  const sign = cash.kind === 'short' ? '− ' : cash.kind === 'over' ? '+ ' : ''
  const sentence = [`Expected ${formatDisplayNumber(cash.expected)}, counted ${formatDisplayNumber(cash.counted)}.`, cash.reason && `Reason: ${cash.reason.toLowerCase()}.`].filter(Boolean).join(' ')
  const off = cash.kind !== 'exact'
  return (
    <section aria-labelledby="close-till-title" className="mx-auto w-full max-w-[992px] space-y-5 px-4 pb-10 pt-6 text-ws-ink">
      <CloseSteps current={2} />
      <div role="status" className="flex items-center gap-2.5 rounded-xl bg-ws-success-tint px-3.5 py-3 text-sm font-semibold text-ws-success-ink">
        {checking ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        <span>{[closed ? `Till closed at ${closed}.` : 'Till closed.', 'Z report is saved.'].join(' ')}</span>
      </div>
      {failed && (
        <p role="alert" className="text-sm">We could not load the result. <button type="button" className="underline" onClick={onRetry}>Try again</button></p>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] gap-6">
        <div className="space-y-4">
          <div className="space-y-1">
            {/* TODO(engine): the Z number (Z-NNNN) comes from Engine #643. */}
            <h1 id="close-till-title" className="text-xl font-bold">Z report</h1>
            <p className="text-sm text-ws-ink-2">{[opened && closed ? `${opened} to ${closed}` : '', cashier].filter(Boolean).join(' · ')}</p>
          </div>
          <section aria-label="Cash check" className={cn('space-y-2 rounded-xl border bg-ws-paper p-4', off ? 'border-ws-amber-ink' : 'border-ws-line')}>
            <div className="flex items-baseline justify-between gap-3">
              <strong className="text-base font-bold">{title}</strong>
              <strong data-testid="variance" className={cn('text-lg font-bold tabular-nums', off ? 'text-ws-amber-ink' : 'text-ws-success-ink')}>{`${sign}${currency} ${formatDisplayNumber(cash.amount)}`}</strong>
            </div>
            <p className="text-sm text-ws-ink-2">{sentence}</p>
            <p className="text-sm text-ws-ink-2">{`Left in the drawer: ${currency} ${formatDisplayNumber(cash.left)}. To the safe: ${currency} ${formatDisplayNumber(cash.safe)}.`}</p>
          </section>
        </div>
        {/* TODO(engine): the Z report article and the sales, adjustments and held cards need Engine #643 and #645. */}
        <div aria-hidden="true" />
      </div>
      <Button className="mx-auto block h-[52px] w-full max-w-[420px] text-base font-semibold" onClick={onDone}>Done</Button>
    </section>
  )
}
