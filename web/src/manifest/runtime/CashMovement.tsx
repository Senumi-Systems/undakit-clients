import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { ApplicationCatalog, ApplicationCatalogQuery, OperationReceipt } from '@/generated/engine-v2'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { MoneyInput } from '@/components/ui/money-input'
import { SegmentedControl } from '@/components/ui/segmented'
import { cn } from '@/lib/utils'
import { toast, TILL_CONFIRM_TOAST_MS } from '@/components/ui/toast'
import { api } from '@/lib/api/client'
import { useTillSession } from '@/lib/till-session'
import { decimalValue } from '@/lib/decimal-input'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { cashMovementPlan, movementFailureMessage, refusalDetail, type MovementDirection } from './cash-movement'

type Row = Record<string, unknown>
const unconfirmed = (receipt: OperationReceipt) => receipt.status === 'accepted' || receipt.status === 'running' || receipt.status === 'outcome_unknown'

/**
 * The pay-out step, in the register body: pay out or pay in with an amount, a reason and an optional note.
 * It records the movement through the published operation; the Engine's refusal is shown in words.
 */
export function CashMovement({ catalog, session, onDone }: { catalog: ApplicationCatalog; session: ApplicationCatalogQuery; onDone: () => void }) {
  // The open till comes from the register's session context, so the movement names the till the register runs on.
  const till = useTillSession()?.till
  const { data: settings } = useSiteSettings()
  const currency = settings?.currency || 'KES'
  const precision = resolvePrecision(undefined, settings?.currency_precision)
  const money = (value: string) => formatCurrency(value, currency, precision)
  const plan = cashMovementPlan(catalog, session)
  const queryClient = useQueryClient()
  const [direction, setDirection] = useState<MovementDirection>('Out')
  const [entry, setEntry] = useState('')
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [amountError, setAmountError] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [refusal, setRefusal] = useState('')
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  // One idempotency key per attempt: a retry of the same input reuses it; a changed input or a definitive result starts a new one.
  const attempt = useRef<{ signature: string; key: string } | null>(null)
  const amount = decimalValue(entry)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"]')) onDone()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onDone])

  if ('problem' in plan) {
    return <section className="mx-auto mt-6 w-full max-w-[560px]"><p role="alert" className="text-sm font-semibold text-ws-red">{plan.problem}</p></section>
  }
  const choice = plan[direction]
  const noun = direction === 'Out' ? 'pay-out' : 'pay-in'

  const submit = async () => {
    if (inFlight.current) return
    setAmountError(amount === null || Number(amount) <= 0 ? 'Enter how much.' : '')
    setReasonError(reason ? '' : 'Pick a reason.')
    if (amount === null || Number(amount) <= 0 || !reason) return
    if (!till) return setRefusal('The till is not open.')
    const body: Row = {
      [choice.sessionField]: till,
      ...(choice.takesDirection ? { direction } : {}),
      amount: choice.amountType === 'number' ? Number(amount) : amount,
      reason,
      ...(note.trim() ? { note: note.trim() } : {}),
    }
    const signature = JSON.stringify(body)
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() }
    const key = attempt.current.key
    inFlight.current = true
    setBusy(true)
    setRefusal('')
    try {
      const receipt = await api.forBusinessScope(catalog.business_scope).executePublishedOperation(choice.operation, body, key)
      if (unconfirmed(receipt)) return setRefusal('The movement is not confirmed yet. Tap again to check: it will not be recorded twice.')
      attempt.current = null
      if (receipt.status !== 'completed') {
        const error = 'error' in receipt ? receipt.error : undefined
        return setRefusal(refusalDetail(error?.details) ?? error?.message ?? 'The movement was not recorded.')
      }
      toast.show({ message: `${direction === 'Out' ? 'Pay-out' : 'Pay-in'} of ${money(amount)} recorded. Open the drawer.`, durationMs: TILL_CONFIRM_TOAST_MS, tillSurface: 'step' })
      await queryClient.invalidateQueries({ queryKey: ['session-gate'] })
      onDone()
    } catch (error) {
      attempt.current = null
      setRefusal(movementFailureMessage(error, 'We could not record it. Try again.'))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return (
    <section className="bg-ws-surface px-4 pt-6 pb-10" aria-labelledby="cash-movement-title">
      <div className="mx-auto w-full max-w-[560px] space-y-4">
        <h1 id="cash-movement-title" className="text-xl font-bold tracking-[-0.01em]">Cash in or out of the drawer</h1>
        <div className="flex flex-col gap-3 rounded-[14px] border border-ws-line bg-ws-paper p-4">
          <SegmentedControl
            label="Direction"
            fullWidth
            className="rounded-[10px] p-1"
            itemClassName="min-h-10 touch:min-h-11 rounded-lg"
            options={[{ value: 'Out', label: 'Pay out' }, { value: 'In', label: 'Pay in' }]}
            value={direction}
            onChange={(value) => {
              setDirection(value === 'In' ? 'In' : 'Out')
              setReason('')
              setReasonError('')
            }}
          />
          <Field id="cash-amount" label="Amount" error={amountError || undefined}>
            <MoneyInput
              id="cash-amount"
              kind="money"
              value={entry}
              onValueChange={(value) => setEntry(value ?? '')}
              currency={currency}
              precision={precision}
              prefixPlacement="inside"
              className={cn('h-[52px] rounded-xl border-2', !amountError && 'border-ws-accent')}
            />
          </Field>
          <Field id="cash-reason" label="Reason" error={reasonError || undefined}>
            <div role="radiogroup" aria-label="Reason" className="flex flex-wrap gap-1.5">
              {choice.reasons.map((option) => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={reason === option}
                  onClick={() => { setReason(option); setReasonError('') }}
                  className={cn('shrink-0 min-h-10 touch:min-h-11 rounded-full border-[1.5px] px-3.5 text-sm font-semibold text-ws-ink', reason === option ? 'border-ws-accent bg-ws-sel' : 'border-ws-line-2 bg-ws-paper')}
                >
                  {option}
                </button>
              ))}
            </div>
          </Field>
          <Field id="cash-note" label="Note" mark="optional">
            <Input id="cash-note" className="min-h-11" placeholder="Who got it, what for" value={note} onChange={(event) => setNote(event.target.value)} />
          </Field>
        </div>
        {refusal && <p role="alert" className="text-[13px] font-semibold text-ws-red">{refusal}</p>}
        <Button block className="h-[52px] min-h-[52px] text-[17px]" disabled={busy} onClick={() => void submit()}>
          {amount && Number(amount) > 0 ? `Record ${noun} of ${money(amount)}` : `Record ${noun}`}
        </Button>
      </div>
    </section>
  )
}
