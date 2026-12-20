import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, RefreshCw } from 'lucide-react'
import { fetchPrintHtml, isNoPrintFormat, listPrintFormats, toPrintTarget } from '@/lib/api/print'
import type { ReceiptSnapshot } from '@/lib/receipt-store'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { Button } from './StudioPrimitives'
import PrintPreview from './PrintPreview'

const positive = (value: string) => /[1-9]/.test(value) && !value.startsWith('-')
const INTERACTIVE = 'button, a, select, textarea, [contenteditable="true"]'
/** A control that owns Enter: buttons and links activate, and a field with text is being typed or scanned into. */
const ownsEnter = (target: EventTarget | null) => target instanceof Element && (Boolean(target.closest(INTERACTIVE)) || (target instanceof HTMLInputElement && target.value !== ''))

/**
 * A confirmed operation's receipt: the on-screen summary from the operation output, the operation's
 * own print format shown as the Engine renders it, and Print, PDF share/download and done actions.
 * The summary stays when the print endpoint fails. Enter or Escape outside a control is the done action.
 */
/** `variant="refund"` words the receipt as money paid back: refund total and method, no change due. */
export default function ReceiptView({ receipt, variant = 'sale', title = 'Payment complete', doneLabel = 'New sale', onDone }: { receipt: ReceiptSnapshot; variant?: 'sale' | 'refund'; title?: string; doneLabel?: string; onDone: () => void }) {
  const { data: settings } = useSiteSettings()
  const money = (value: string) => formatCurrency(value, settings?.currency || 'KES', resolvePrecision(undefined, settings?.currency_precision))
  const subject = { operationRef: receipt.operationRef, executionId: receipt.executionId }
  const formats = useQuery({ queryKey: ['print-formats', subject], queryFn: ({ signal }) => listPrintFormats(subject, signal), retry: false, staleTime: 60_000 })
  const format = formats.data?.[0]
  const target = format ? toPrintTarget(format.name, subject) : undefined
  const html = useQuery({ queryKey: ['print', target], queryFn: ({ signal }) => fetchPrintHtml(target!, signal), enabled: Boolean(target), retry: false, staleTime: 0 })
  const failed = (formats.isError && !isNoPrintFormat(formats.error)) || html.isError
  const loading = formats.isPending || (Boolean(target) && html.isPending)
  const retry = () => { void (formats.isError ? formats.refetch() : html.refetch()) }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      if (event.key === 'Escape' || (event.key === 'Enter' && !ownsEnter(event.target))) onDone()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onDone])

  return (
    <section aria-label="Receipt" className="space-y-3 rounded-lg border p-3">
      <div className="text-center" role="status">
        <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" aria-hidden="true" />
        <p className="text-lg font-semibold">{title}</p>
        {receipt.reference && <p className="text-xs text-muted-foreground">{receipt.reference}</p>}
        {variant === 'refund' && <p className="text-sm text-muted-foreground">Refund total</p>}
        <p data-testid="receipt-total" className="text-4xl font-bold tabular-nums">{money(receipt.total)}</p>
        {variant === 'refund'
          ? <p className="text-sm text-muted-foreground">Refunded in {[...new Set(receipt.payments.map((line) => line.method))].join(', ')}</p>
          : positive(receipt.change)
          ? <p className="text-lg">Change due <span data-testid="tender-change" className="font-bold tabular-nums">{money(receipt.change)}</span></p>
          : <p className="text-sm text-muted-foreground">No change due</p>}
      </div>
      <Button type="button" className="h-14 w-full text-lg" onClick={onDone}>{doneLabel}</Button>
      {failed && (
        <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <span className="flex-1">The printable receipt could not be loaded. The {variant === 'refund' ? 'return' : 'sale'} is recorded.</span>
          <Button type="button" variant="outline" className="h-12" onClick={retry}><RefreshCw className="mr-1 h-4 w-4" />Retry</Button>
        </div>
      )}
      {loading && <p className="text-sm text-muted-foreground" role="status">Preparing receipt...</p>}
      {target && html.data ? (
        <PrintPreview target={target} reference={receipt.reference || receipt.executionId} paper={format?.paper} />
      ) : !loading && (
        <div className="space-y-2 text-sm">
          <ul className="divide-y rounded-md border">
            {receipt.lines.map((line, index) => (
              <li key={index} className="flex justify-between gap-2 px-3 py-2"><span className="min-w-0 flex-1 truncate">{line.label} x {line.quantity}</span><span className="tabular-nums">{money(line.amount)}</span></li>
            ))}
            {receipt.payments.map((line, index) => (
              <li key={`p${index}`} className="flex justify-between gap-2 px-3 py-2 font-medium"><span>{line.method}</span><span className="tabular-nums">{money(line.amount)}</span></li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
