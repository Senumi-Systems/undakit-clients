import { useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Delete } from 'lucide-react'
import type { ApplicationCatalog, ApplicationCatalogOperation, ApplicationCatalogQuery, OperationReceipt } from '@/generated/engine-v2'
import { receiptReference } from '@/components/views/published/ReceiptSummary'
import { Button } from '@/components/ui/button'
import { api, UndakitApiError } from '@/lib/api/client'
import { useAuthStore } from '@/lib/auth-store'
import { decimalValue, nextDecimalText } from '@/lib/decimal-input'
import { operationOutput } from '@/lib/operation-output'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { cn } from '@/lib/utils'
import { resultRows } from './session-gate'
import { DrawerCount } from './DrawerCount'
import { countLines, drawerTotal, type DrawerCounts } from './drawer-count'
import { CashDifferenceCard, type BreakdownRow } from './CashDifferenceCard'
import { CloseSteps } from './CloseSteps'
import { CloseZReport, type ZCash } from './CloseZReport'
import { TillClosed } from './TillClosed'
import { formatDisplayNumber } from '@/lib/formatters'
import { clockTime, closeFailureMessage, paidSaleCount, closeTillPlan, countValue, differenceInputs, findClosedRow, localVariance, queryInputName, reasonRequired, refusalText, REASON_OVER, shiftAlreadyClosed, takenOut, varianceOutcome } from './close-till'

type Row = Record<string, unknown>
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back']
const frame = 'mx-auto mt-6 w-full max-w-[592px] space-y-5 px-4 pb-10 text-ws-ink'
/** The difference step is wider on the board (640 content) than the count step (560). */
const wideFrame = 'mx-auto mt-6 w-full max-w-[672px] space-y-5 px-4 pb-10 text-ws-ink'
const card = 'mx-auto mt-6 w-full max-w-md space-y-4 rounded-xl border bg-background p-4 text-center [&_button]:min-h-12 [&_button]:min-w-12'
const outline = 'rounded-lg border px-4 text-base font-medium hover:bg-muted'
/** Board input focus: the field's own border turns accent with a 3 px soft glow (25%). */
const moneyField = 'h-[52px] w-full rounded-xl border-2 border-ws-line-control bg-ws-paper px-3 text-right text-lg font-semibold tabular-nums text-ws-ink focus:border-ws-accent focus:shadow-[0_0_0_3px_rgb(100_149_237/0.25)] focus:outline-none'
const unconfirmed = (receipt: OperationReceipt) => receipt.status === 'accepted' || receipt.status === 'running' || receipt.status === 'outcome_unknown'

/** One idempotency key per attempt: retries of the same input reuse it; a changed input or a definitive result starts a new one. */
function useAttempt() {
  const [attempt] = useState(() => {
    let current: { signature: string; key: string } | null = null
    return {
      key(signature: string) {
        if (current?.signature !== signature) current = { signature, key: crypto.randomUUID() }
        return current.key
      },
      reset() { current = null },
    }
  })
  return attempt
}

/** Closing flow for the open till: blind count, difference check, then the server variance and Z report. Done returns to the open-till gate. */
export function CloseTill({ catalog, query, row, counter, onExit }: { catalog: ApplicationCatalog; query: ApplicationCatalogQuery; row: Row; counter?: string; onExit: () => void }) {
  const { data: settings } = useSiteSettings()
  const currency = settings?.currency || 'KES'
  const precision = resolvePrecision(undefined, settings?.currency_precision)
  const money = (value: unknown) => formatCurrency(value, currency, precision)
  const plan = useMemo(() => closeTillPlan(catalog, query), [catalog, query])
  const user = useAuthStore((state) => state.user)
  const cashierName = user?.full_name || user?.name
  const queryClient = useQueryClient()
  const [step, setStep] = useState<'count' | 'confirm'>('count')
  const [entry, setEntry] = useState('')
  const [quantities, setQuantities] = useState<DrawerCounts>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<OperationReceipt | null>(null)
  const [view, setView] = useState<'z' | 'closed'>('z')
  const [closedAt, setClosedAt] = useState('')
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [left, setLeft] = useState('')
  const inFlight = useRef(false)
  const till = useAttempt()
  // With denominations configured the count is the note and coin table; otherwise the keypad takes the total.
  const denominations = settings?.denominations ?? []
  const tableMode = denominations.length > 0
  const lines = tableMode ? countLines(denominations, quantities) : []
  const tableTotal = tableMode && lines.length ? drawerTotal(denominations, quantities) : ''
  const count = decimalValue(tableMode ? tableTotal : entry)
  const variance = count === null ? NaN : localVariance(count, row.expected_cash, precision)
  const needsReason = !('problem' in plan) && 'difference_reason' in plan.difference && reasonRequired(variance)
  const reference = done && done.status === 'completed' ? receiptReference(operationOutput(done.output)) : ''
  const closedQueries = 'problem' in plan ? [] : plan.closed
  const expectedQuery = 'problem' in plan ? undefined : plan.expected
  const breakdown = useQuery({
    queryKey: ['close-till', 'expected', row.name],
    enabled: !!expectedQuery && step === 'confirm',
    queryFn: async () => {
      const input = expectedQuery && queryInputName(catalog, expectedQuery)
      const result = await api.forBusinessScope(catalog.business_scope).executePublishedQuery(expectedQuery!, { [input!]: row.name }, undefined, expectedQuery!.page_limit)
      return resultRows(result)[0] ?? null
    },
  })
  const salesQuery = 'problem' in plan ? undefined : plan.sales
  const sales = useQuery({
    queryKey: ['close-till', 'sales', row.name],
    enabled: !!salesQuery && step === 'confirm',
    queryFn: async () => {
      const input = queryInputName(catalog, salesQuery!)
      const result = await api.forBusinessScope(catalog.business_scope).executePublishedQuery(salesQuery!, { [input]: row.name }, undefined, salesQuery!.page_limit)
      return paidSaleCount(resultRows(result))
    },
  })
  const closed = useQuery({
    queryKey: ['close-till', 'closed', reference],
    enabled: closedQueries.length > 0 && !!reference,
    queryFn: async () => {
      const scopedQueries = api.forBusinessScope(catalog.business_scope)
      const found = await findClosedRow(closedQueries, reference, (closedQuery) => scopedQueries.executePublishedQuery(closedQuery, { name: reference }, undefined, closedQuery.page_limit))
      if (!found) throw new Error('missing')
      return found
    },
  })
  if ('problem' in plan) {
    return <section className={card}><p role="alert" className="text-base font-medium">{plan.problem}</p><button type="button" className={outline} onClick={onExit}>Back to register</button></section>
  }
  const scoped = api.forBusinessScope(catalog.business_scope)
  const pick = (fields: string[]) => Object.fromEntries(fields.map((field) => [field, row[field]]))
  const failed = (receipt: OperationReceipt, fallback: string) => ('error' in receipt && receipt.error ? refusalText(receipt.error, fallback) : fallback)

  const submit = async () => {
    if (inFlight.current || count === null) return
    if (needsReason && !reason) return setError('Pick a reason before closing.')
    const counts = lines.map((line) => ({ denomination: Number(line.value), quantity: line.quantity }))
    const body = { ...pick(plan.fields), [plan.countField]: countValue(plan, count), ...differenceInputs(plan, { reason, note, left, counts }) }
    const execute = (operation: ApplicationCatalogOperation) => scoped.executePublishedOperation(operation, body, till.key(`${operation.operation_ref}:${JSON.stringify(body)}`))
    const refused = (message?: string) => !!plan.fallback && shiftAlreadyClosed(message)
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      let receipt = await execute(plan.operation).catch((closeError: unknown) => {
        if (!(closeError instanceof UndakitApiError) || !refused(closeError.message)) throw closeError
        till.reset()
        return execute(plan.fallback!)
      })
      if (receipt.status !== 'completed' && !unconfirmed(receipt) && refused(failed(receipt, ''))) {
        till.reset()
        receipt = await execute(plan.fallback!)
      }
      if (unconfirmed(receipt)) return setError('The till is not confirmed closed yet. Tap again to check: it will not be recorded twice.')
      till.reset()
      if (receipt.status !== 'completed') return setError(failed(receipt, 'The till could not be closed.'))
      setClosedAt(new Date().toISOString())
      setDone(receipt)
    } catch (closeError) {
      if (closeError instanceof UndakitApiError && [400, 403, 409, 422].includes(closeError.status)) till.reset()
      setError(closeFailureMessage(closeError))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const finish = async () => {
    await queryClient.invalidateQueries({ queryKey: ['session-gate'] })
    onExit()
  }

  if (done) {
    const closedTime = clockTime(closed.data?.closed_at ?? closedAt)
    if (view === 'closed') {
      return <TillClosed counter={counter} cashier={cashierName} closed={closedTime} left={`${currency} ${formatDisplayNumber(left || '0')}`} onOpen={() => void finish()} onSeeZ={() => setView('z')} onBack={() => queryClient.invalidateQueries({ queryKey: ['session-gate'] })} />
    }
    const outcome = closed.data ? varianceOutcome(closed.data.variance) : null
    const cash: ZCash = {
      kind: outcome?.kind ?? (variance < 0 ? 'short' : variance > 0 ? 'over' : 'exact'),
      amount: outcome?.amount ?? String(Math.abs(variance)),
      expected: closed.data ? closed.data.expected_cash : row.expected_cash,
      counted: String(closed.data?.closing_count ?? count),
      reason,
      left: left || '0',
      safe: takenOut(String(count), left, precision),
    }
    return (
      <CloseZReport opened={clockTime(row.creation)} closed={closedTime} cashier={cashierName} cash={cash} currency={currency}
        checking={closedQueries.length > 0 && closed.isLoading} failed={closed.isError} onRetry={() => void closed.refetch()} onDone={() => setView('closed')} />
    )
  }

  const taken = count === null ? NaN : takenOut(count, left, precision)
  const reasonLabel = variance < 0 ? 'Why is the cash short?' : 'Why is there extra cash?'
  const salesText = sales.data === undefined ? '' : `${sales.data} ${sales.data === 1 ? 'sale' : 'sales'}`
  const rows = breakdown.data
  const expectedRows: BreakdownRow[] | undefined = rows ? [
    { label: 'Opening float', value: rows.opening_float },
    { label: 'Cash sales', value: rows.cash_sale_total, sign: '+' },
    ...(Number(rows.payin_total ?? 0) !== 0 ? [{ label: `Pay-ins (${String(rows.payin_count ?? 0)})`, value: rows.payin_total, sign: '+' as const }] : []),
    { label: `Cash refunds (${String(rows.cash_refund_count ?? 0)})`, value: rows.cash_refund_total, sign: '−' },
    { label: `Pay-outs (${String(rows.payout_count ?? 0)})`, value: rows.payout_total, sign: '−' },
    { label: 'Expected in the drawer', value: rows.expected_cash },
  ] : undefined
  return (
    <section className={step === 'count' ? frame : wideFrame} aria-labelledby="close-till-title">
      {step === 'count' ? (
        <>
          <CloseSteps current={0} />
          <div className="space-y-1">
            <h1 id="close-till-title" className="text-xl font-bold">Count the cash drawer</h1>
            <p className="text-sm text-ws-ink-2">Count before you see what the till expects. That keeps every count honest.</p>
          </div>
          {tableMode ? (
            <DrawerCount label="Cash counted by note and coin" idPrefix="close-count" denominations={denominations} quantities={quantities} onChange={setQuantities}
              total={tableTotal || '0'} currency={currency} precision={precision} autoFocusFirst />
          ) : (
            <>
            <output className="block text-4xl font-bold tabular-nums" aria-live="polite">{currency} {entry || '0'}</output>
            <div className="grid grid-cols-3 gap-2">
              {KEYS.map((key) => (
                <Button key={key} variant="secondary" className="h-14 text-xl" aria-label={key === 'back' ? 'Backspace' : key}
                  onClick={() => setEntry((value) => key === 'back' ? value.slice(0, -1) : nextDecimalText(value, value + key, { precision, allowNegative: false }))}>
                  {key === 'back' ? <Delete className="mx-auto h-5 w-5" /> : key}
                </Button>
              ))}
            </div>
            </>
          )}
          <Button className="h-[52px] w-full text-base font-semibold" disabled={count === null} onClick={() => setStep('confirm')}>Next: compare with the till</Button>
          <div className="text-center"><Button variant="quiet" className="min-h-11" onClick={onExit}>Cancel, keep selling</Button></div>
        </>
      ) : (
        <>
          <CloseSteps current={1} />
          <div className="space-y-1">
            <h1 id="close-till-title" className="text-xl font-bold">Check the difference</h1>
            <p className="text-sm text-ws-ink-2">{[clockTime(row.creation) && `Shift since ${clockTime(row.creation)}`, salesText, cashierName].filter(Boolean).join(' · ')}</p>
          </div>
          <CashDifferenceCard expected={row.expected_cash} counted={count ?? '0'} variance={variance} breakdown={expectedRows} />
          {needsReason && (
            <fieldset aria-label={reasonLabel} className="space-y-3 rounded-xl border bg-ws-paper p-4">
              <h2 className="text-base font-bold">{reasonLabel}</h2>
              <p className="text-sm text-ws-ink-2">{`Differences over ${currency} ${REASON_OVER} need a reason.`}</p>
              <div role="radiogroup" aria-label="Reason" className="flex flex-wrap gap-2">
                {plan.reasons.map((option) => (
                  <button key={option} type="button" role="radio" aria-checked={reason === option} onClick={() => setReason(option)}
                    className={cn('min-h-11 rounded-full border-[1.5px] px-3.5 text-sm font-semibold', reason === option ? 'border-ws-ink bg-ws-sel' : 'border-ws-line-2 bg-ws-paper')}>
                    {option}
                  </button>
                ))}
              </div>
              <label htmlFor="close-till-note" className="block text-sm font-medium">What happened <span className="text-ws-ink-3">(optional)</span></label>
              <input id="close-till-note" className={cn(moneyField, 'h-11 border text-left text-base font-normal')} value={note} onChange={(event) => setNote(event.target.value)} />
            </fieldset>
          )}
          {'left_in_drawer' in plan.difference && (
            <section className="space-y-3 rounded-xl border bg-ws-paper p-4">
              <label htmlFor="close-till-left" className="block text-base font-bold">Leave in the drawer for the next shift</label>
              <input id="close-till-left" inputMode="decimal" placeholder="0" className={moneyField} value={left}
                onChange={(event) => setLeft(nextDecimalText(left, event.target.value, { precision, allowNegative: false }))} />
              <p className="flex justify-between text-base"><span>Take to the safe or bank</span><strong data-testid="taken-out" className="tabular-nums">{money(taken)}</strong></p>
            </section>
          )}
          <p className="text-sm text-ws-ink-2">Closing ends this shift. No more sales can go on it, and the Z report is saved for good.</p>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex gap-2">
            <Button variant="secondary" className="h-[52px] flex-1 text-base" disabled={busy} onClick={() => { setError(''); setStep('count') }}>Recount</Button>
            <Button className="h-[52px] flex-[3] text-base font-semibold" disabled={busy} onClick={() => void submit()}>Close till</Button>
          </div>
        </>
      )}
    </section>
  )
}
