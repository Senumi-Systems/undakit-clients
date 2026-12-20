import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Barcode, ChevronLeft } from 'lucide-react'
import type { ApplicationCatalog, ApplicationCatalogQuery, OperationReceipt } from '@/generated/engine-v2'
import type { PageManifest } from '@/manifest/schema/page'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { toast, TILL_CONFIRM_TOAST_MS } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import { api, UndakitApiError } from '@/lib/api/client'
import { resolvePaymentIntents } from '@/lib/api/payments'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { refusalDetail } from './cash-movement'
import { lineLabel, NOT_SET_UP, plainQuantity, resolveNames, refundTotal, returnFailureMessage, returnInput, returnPlan, type ReturnPlan } from './returns'
import { resultRows } from './session-gate'

type Row = Record<string, unknown>
type Lookup = NonNullable<ReturnPlan['lookup']>
const unconfirmed = (receipt: OperationReceipt) => receipt.status === 'accepted' || receipt.status === 'running' || receipt.status === 'outcome_unknown'
const pad = (value: number) => String(value).padStart(2, '0')

/** Day and clock of a sale as the board draws them: "Today 11:52" for today, else the date. Empty without a time. */
function saleWhen(creation: unknown): string {
  if (typeof creation !== 'string' || !creation) return ''
  const [day, time = ''] = creation.split(/[ T]/)
  const now = new Date()
  const today = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join('-')
  return `${day === today ? 'Today' : day} ${time.slice(0, 5)}`.trim()
}

/**
 * The refund screen, a register phase as the WS-Till refund board draws it: a receipt lookup that finds as you type,
 * the found sale, the lines still to return (ticked, all their remaining quantity), the reason, restock when the
 * Engine publishes it, and refund in cash. The Engine's refusal is shown in its own words.
 */
export function ReturnFlow({ catalog, manifest, row, onDone }: { catalog: ApplicationCatalog; manifest: PageManifest; row: Row; onDone: () => void }) {
  const plan = useMemo(() => returnPlan(manifest, catalog), [manifest, catalog])
  const problem = plan?.problem ?? (plan?.lookup ? undefined : NOT_SET_UP)
  if (!plan) return null
  if (problem || !plan.lookup) return <section className="bg-ws-surface px-4 pt-6 pb-10"><p role="alert" className="mx-auto max-w-[620px] text-sm font-semibold text-ws-red">{problem}</p></section>
  return <RefundScreen catalog={catalog} plan={plan} lookup={plan.lookup} row={row} onDone={onDone} />
}

function RefundScreen({ catalog, plan, lookup, row, onDone }: { catalog: ApplicationCatalog; plan: ReturnPlan; lookup: Lookup; row: Row; onDone: () => void }) {
  const { data: settings } = useSiteSettings()
  const currency = settings?.currency || 'KES', precision = resolvePrecision(undefined, settings?.currency_precision)
  const money = (value: unknown) => formatCurrency(value, currency, precision)
  const scoped = api.forBusinessScope(catalog.business_scope), queryClient = useQueryClient()
  const run = (target: ApplicationCatalogQuery, input: Row) => scoped.executePublishedQuery(target, input, undefined, target.page_limit).then(resultRows)
  const [entry, setEntry] = useState('')
  const receipt = entry.trim()
  const [ticked, setTicked] = useState<Record<string, boolean>>({})
  // No reason is chosen for the cashier: a pre-chosen one gets recorded unread.
  const [reason, setReason] = useState('')
  const [restock, setRestock] = useState(false)
  const [tried, setTried] = useState(false)
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const inFlight = useRef(false) // ignores taps while a refund is in flight
  // One idempotency key per attempt: a retry of the same input reuses it; changed lines or a definitive result start a new one.
  const [attempt] = useState(() => {
    let current: { signature: string; key: string } | null = null
    return { key: (signature: string) => (current?.signature === signature ? current : (current = { signature, key: crypto.randomUUID() })).key, reset: () => { current = null } }
  })
  const context = Object.fromEntries(lookup.context.map((input) => [input, row[plan.context[input]]]))
  const found = useQuery({
    queryKey: ['returns', 'lookup', receipt, context], enabled: receipt !== '',
    queryFn: async () => (await run(lookup.query, { ...context, [lookup.receipt]: receipt }))[0] ?? null,
  })
  const sale = found.data
  const saleName = sale ? String(sale.name) : ''
  const lines = useQuery({ queryKey: ['returns', 'lines', saleName], enabled: !!saleName, queryFn: () => run(plan.lines, { [plan.lineInput]: saleName }) })
  const payments = useQuery({ queryKey: ['returns', 'payments', saleName], enabled: !!saleName, queryFn: () => (plan.payments ? run(plan.payments.query, { [plan.payments.input]: saleName }) : Promise.resolve([])) })
  const ids = plan.names ? [...new Set((lines.data ?? []).map((line) => String(line[plan.names!.source])))] : []
  const names = useQuery({
    queryKey: ['returns', 'names', ids], enabled: ids.length > 0,
    queryFn: () => resolveNames((cursor) => scoped.executePublishedQuery(plan.names!.query, {}, cursor, plan.names!.query.page_limit).then((page) => ({ rows: resultRows(page), next: page.next_cursor })), ids, plan.names!.field),
  })
  const named = (line: Row) => plan.names && names.data?.find((item) => item[plan.names!.field] === line[plan.names!.source])
  const left = (line: Row) => String(line[`remaining_${plan.quantity}`] ?? '0')
  // Only lines with something left to return are offered; the first is ticked, as the board draws it.
  const rows = (lines.data ?? []).filter((line) => Number(left(line)) > 0)
  const on = (line: Row, index: number) => ticked[String(line.name)] ?? index === 0
  const picked = Object.fromEntries(rows.map((line, index) => [String(line.name), on(line, index) ? left(line) : '0']))
  const total = refundTotal(rows, picked, plan.price)
  const method = plan.methods[0] ?? ''
  const methods = [...new Set((payments.data ?? []).map((line) => String(line.method)).filter(Boolean))].join(' · ')
  const meta = [saleWhen(sale?.creation), methods, String(sale?.customer ?? '')].filter(Boolean).join(' · ')

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"]')) onDone()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onDone])

  const save = async () => {
    if (inFlight.current || !plan.operation) return
    if (Number(total) <= 0 || !reason) return setTried(true)
    const body = returnInput(plan, catalog, { lines: rows, picked, receipt: saleName, reason, restock, row, method, total, currency })
    const key = attempt.key(JSON.stringify(body))
    inFlight.current = true; setBusy(true); setError('')
    try {
      if (plan.payment) {
        const resolved = await resolvePaymentIntents({ lines: body[plan.paymentsField] as Row[], sessionId: key, currency, operationRef: plan.operation.operation_ref, payment: plan.payment })
        if (resolved.failed.length || resolved.pending.length) return setError(`The refund payment is not confirmed (${[...resolved.failed, ...resolved.pending].join(', ')}). Try again.`)
        body[plan.paymentsField] = resolved.lines
      }
      const result = await scoped.executePublishedOperation(plan.operation, body, key)
      if (unconfirmed(result)) return setError('The refund is not confirmed yet. Tap again to check: it will not be refunded twice.')
      attempt.reset()
      if (result.status !== 'completed') return setError(refusalDetail('error' in result ? result.error?.details : undefined) ?? returnFailureMessage('error' in result ? result.error : undefined))
      toast.show({ message: `Refunded ${money(total)}. Give the cash from the drawer.`, durationMs: TILL_CONFIRM_TOAST_MS, tillSurface: 'step' })
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['session-gate'] }), queryClient.invalidateQueries({ queryKey: ['returns'] })])
      onDone()
    } catch (failure) {
      if (failure instanceof UndakitApiError && failure.status < 500) attempt.reset()
      setError(refusalDetail(failure instanceof UndakitApiError ? failure.details : undefined) ?? returnFailureMessage(failure))
    } finally { inFlight.current = false; setBusy(false) }
  }

  const message = error || (tried && Number(total) <= 0 ? 'Tick at least one item.' : '') || (tried && !reason ? 'Choose why the items came back.' : '')
  return (
    <section className="bg-ws-surface px-4 pt-6 pb-10" aria-labelledby="refund-title">
      <div className="mx-auto w-full max-w-[620px] space-y-4">
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="icon" aria-label="Back to the sale" className="size-10 touch:size-11" onClick={onDone}><ChevronLeft className="size-[18px]" /></Button>
          <h1 id="refund-title" className="text-xl font-bold tracking-[-0.01em]">Refund a sale</h1>
        </div>
        <div className="relative">
          <label htmlFor="refund-receipt" className="sr-only">Receipt number or scan the receipt</label>
          <Barcode className="pointer-events-none absolute top-[15px] left-3.5 size-5 text-ws-ink-3" aria-hidden="true" />
          <Input id="refund-receipt" value={entry} onChange={(event) => setEntry(event.target.value)} placeholder="Receipt number, or scan the receipt" autoComplete="off" inputClassName="h-[52px] rounded-xl border-2 border-ws-accent bg-ws-paper pl-[46px] text-[17px] text-ws-ink" />
        </div>
        {found.isError && <p role="alert" className="text-sm font-semibold text-ws-red">We could not open that receipt. Check the connection and try again.</p>}
        {receipt.length > 2 && found.isSuccess && !sale && <div role="status" className="rounded-xl border border-ws-line bg-ws-paper p-5 text-sm text-ws-ink-2">No sale with that number at this shop. Check the number on the receipt, or search Sales.</div>}
        {sale && (
          <section className="space-y-3 rounded-[14px] border border-ws-line bg-ws-paper p-4">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><strong className="text-base">{saleName}</strong><span className="text-[13px] text-ws-ink-3">{meta}</span></div>
            <fieldset className="m-0 flex flex-col border-0 p-0">
              <legend className="pb-1.5 text-[13px] font-semibold text-ws-ink-2">Items to refund</legend>
              {rows.map((line, index) => {
                const name = lineLabel(line, plan, named(line))
                return (
                  <div key={String(line.name)} className="flex min-h-[52px] items-center justify-between gap-3 border-t border-ws-line-faint px-1">
                    <Checkbox size="md" checked={on(line, index)} onChange={(event) => setTicked({ ...ticked, [String(line.name)]: event.target.checked })}>{`${plainQuantity(left(line))} × ${name}`}</Checkbox>
                    <span className="font-semibold tabular-nums">{money(refundTotal([line], { [String(line.name)]: left(line) }, plan.price))}</span>
                  </div>
                )
              })}
            </fieldset>
            <span id="refund-why" className="text-[13px] font-semibold text-ws-ink-2">Why</span>
            <div role="radiogroup" aria-labelledby="refund-why" className="flex flex-wrap gap-1.5">
              {plan.reason.options.map((option) => (
                <button key={option} type="button" role="radio" aria-checked={reason === option} onClick={() => setReason(option)} className={cn('shrink-0 min-h-10 touch:min-h-11 rounded-full border-[1.5px] px-3.5 text-sm font-semibold text-ws-ink', reason === option ? 'border-ws-accent bg-ws-sel' : 'border-ws-line-2 bg-ws-paper')}>{option}</button>
              ))}
            </div>
            {plan.restock && <Checkbox checked={restock} onChange={(event) => setRestock(event.target.checked)}>Put the items back in stock</Checkbox>}
            {message && <p role="alert" className="text-[13px] font-semibold text-ws-red">{message}</p>}
          </section>
        )}
        {sale && <Button type="button" block className="h-[52px] min-h-[52px] text-[17px]" disabled={busy} onClick={() => void save()}>{Number(total) > 0 ? `Refund ${money(total)} in ${method.toLowerCase()}` : 'Refund'}</Button>}
      </div>
    </section>
  )
}
