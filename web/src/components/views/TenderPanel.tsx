import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import type { OperationReceipt } from '@/generated/engine-v2'
import { api, UndakitApiError } from '@/lib/api/client'
import { acquirePublishedOperationIntent, clearPublishedOperationIntent, readPendingPublishedOperationIntent } from '@/lib/api/operation-intents'
import { usePaymentAccounts } from '@/lib/api/payment-accounts'
import { createPaymentLink, getPaymentIntent, paymentLinkKey, resolvePaymentIntents } from '@/lib/api/payments'
import { navigationQueryKey } from '@/lib/api/system'
import { useAuthStore } from '@/lib/auth-store'
import { useBusinessCatalog } from '@/lib/business-catalog-context'
import { lineId, useScopedCart } from '@/lib/cart-store'
import { exactCartTotal } from '@/lib/checkout'
import { operationOutput, operationTotal } from '@/lib/operation-output'
import { checkoutStorageKey, clearPaymentLinkAttempt, clearStkPaymentAttempt, readPaymentLinkAttempt, readStkPaymentAttempt, writePaymentLinkAttempt, writeStkPaymentAttempt, type PendingPaymentLinkAttempt, type PendingStkPaymentAttempt } from '@/lib/payment-session'
import { buildReceiptSnapshot, NEW_SALE_EVENT, useLastReceipt, useReceiptStore } from '@/lib/receipt-store'
import { recordRecentSales } from '@/lib/till-recent'
import { shortcutProps } from '@/lib/register-shortcuts'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { formatDisplayNumber } from '@/lib/formatters'
import { literalList, MANUAL_METHOD, manualPaymentSupported, pendingSaleInput, quickCashAmounts, reveal, tenderContext, tenderFailureMessage, tenderInput, tenderMethods, tenderTotals, shortfall, type TenderPayment } from '@/lib/tender'
import { MoneyInput } from '@/components/ui/money-input'
import { useSaleNumberStore } from '@/lib/till-numbers'
import { useTenantExperience } from '@/lib/tenant-experience'
import { cn } from '@/lib/utils'
import { inputSchemaFor } from './published/PublishedOperationForm'
import type { ViewComponentProps } from './registry'
import ManualPaymentEntry from './ManualPaymentEntry'
import SaleReceipt from './SaleReceipt'
import { Button } from './StudioPrimitives'

const positive = (value: string) => /[1-9]/.test(value) && !value.startsWith('-')
const validKenyanPhone = (value: string) => /^254[17]\d{8}$/.test(value)
type Status = { kind: 'idle' | 'busy' } | { kind: 'failed' | 'payment_pending' | 'payment_unknown'; message: string }

/** The payment-intent session for one attempt; a retry replays the same intents. */
function attemptId(identity: string, rotate = false): string {
  const key = `undakit.payment-session:v1:${identity}`
  try {
    const id = (!rotate && localStorage.getItem(key)) || crypto.randomUUID()
    localStorage.setItem(key, id)
    return id
  } catch { return crypto.randomUUID() }
}

/** Scopes the manual mobile-money intents of one sale; it changes only when a sale completes. */
function manualScope(identity: string, rotate = false): string {
  const key = `undakit.manual-payment-sale:v1:${identity}`
  try {
    const id = (!rotate && localStorage.getItem(key)) || crypto.randomUUID()
    localStorage.setItem(key, id)
    return id
  } catch { return '' }
}

/** Takes payment for the scoped cart through the bound operation. Each payment line carries the
 * amount applied to the total; change due (cash handed over above it) is shown here only. */
export default function TenderPanel({ config, resources = {} }: ViewComponentProps) {
  const catalog = useBusinessCatalog()
  const { data: settings } = useSiteSettings()
  const actorId = useAuthStore((state) => state.user?.name ?? '')
  const cart = useScopedCart()
  const reservedSaleNumber = useSaleNumberStore((state) => state.slot(cart.scopeKey).current)
  const businessName = useTenantExperience().branding.app_name || 'Business'
  const currency = settings?.currency || 'KES', precision = resolvePrecision(undefined, settings?.currency_precision)
  const money = (value: string) => formatCurrency(value, currency, precision)
  const bindings = config.bindings ?? {}
  const operation = catalog?.published_operations.find((entry) => entry.operation_ref === bindings.submit_operation_ref)
  const beginPaymentOperation = catalog?.published_operations.find((entry) => entry.operation_ref === bindings.begin_payment_operation_ref)
  const settlePaymentOperation = catalog?.published_operations.find((entry) => entry.operation_ref === bindings.settle_payment_operation_ref)
  const schema = catalog && operation ? inputSchemaFor(catalog, operation) : undefined
  const paymentOperation = settlePaymentOperation ?? operation
  const payment = paymentOperation?.payment ?? operation?.payment
  const viewMethods = payment ? tenderMethods(bindings.methods, schema, payment) : []
  let identity = ''
  try { if (catalog && operation) identity = checkoutStorageKey(navigationQueryKey()[1], config.id, actorId, catalog.business_scope, operation.operation_ref) } catch { identity = '' }
  const savedStk = identity ? readStkPaymentAttempt(identity) : null
  const savedLink = identity ? readPaymentLinkAttempt(identity) : null
  // Mobile money uses a saved Payment Account for both STK prompts and manual recording.
  const manualPublished = Boolean(payment && manualPaymentSupported(schema, payment))
  const offersManual = manualPublished && viewMethods.includes(MANUAL_METHOD)
  const register = String(tenderContext(config.context, resources).register ?? '')
  const paymentAccounts = usePaymentAccounts(offersManual, cart.scopeKey, register)
  // Cash-only until the till has a payment account for a non-cash method: no account, no mobile money.
  const manualReady = offersManual && paymentAccounts.accounts.length > 0
  const methods = viewMethods.filter((name) => name !== MANUAL_METHOD || manualReady)
  const [picked, setPicked] = useState(() => savedStk || savedLink ? MANUAL_METHOD : '')
  const method = methods.includes(picked) ? picked : methods[0] ?? ''
  const isMobileMoney = offersManual && method === MANUAL_METHOD
  const [collectionMode, setCollectionMode] = useState<'manual' | 'stk' | 'link'>(() => savedLink ? 'link' : savedStk ? 'stk' : 'manual')
  const isSTK = isMobileMoney && collectionMode === 'stk'
  const isPaymentLink = isMobileMoney && collectionMode === 'link'
  const isManual = isMobileMoney && collectionMode === 'manual'
  const [accountPick, setAccountPick] = useState(() => savedLink?.account_id ?? savedStk?.account_id ?? ''), [code, setCode] = useState(''), [phone, setPhone] = useState(() => savedStk?.phone ?? '')
  const account = paymentAccounts.accounts.find((entry) => entry.name === accountPick)?.name ?? paymentAccounts.accounts[0]?.name ?? ''
  const missingCode = isManual && !code
  const missingPhone = isSTK && !validKenyanPhone(phone)
  const [payments, setPayments] = useState<TenderPayment[]>([]), [entry, setEntry] = useState('')
  const [status, setStatus] = useState<Status>(() => savedLink
    ? { kind: 'payment_unknown', message: 'A previous payment link is still open. Check its status before checkout can continue.' }
    : savedStk ? { kind: 'payment_unknown', message: 'A previous M-Pesa prompt needs a status check before checkout can continue.' }
    : { kind: 'idle' })
  const [stkAttempt, setStkAttempt] = useState<PendingStkPaymentAttempt | null>(savedStk)
  const [linkAttempt, setLinkAttempt] = useState<PendingPaymentLinkAttempt | null>(savedLink)
  const [linkCopyStatus, setLinkCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const busy = useRef(false)
  const total = exactCartTotal(cart.items)
  // Mobile money pre-fills the balance; a typed amount is a part of it. Cash takes what is typed.
  const dueNow = tenderTotals(total, payments, null).due
  const totals = tenderTotals(total, payments, entry || (isMobileMoney ? dueNow : null))
  const [tried, setTried] = useState(false)
  // A quick amount replaces the typed text: the amount field remounts so it shows the new value.
  const [pick, setPick] = useState(0)
  // Money received by mobile never leaves change.
  const change = isMobileMoney ? '0' : totals.change
  const tender = (amount: string): TenderPayment => ({ method, amount, ...(isMobileMoney ? { account, code, phone, collectionMode } : {}) })
  // Exact is its own button; the chips are the view's quick cash notes rounded up from the amount due.
  const chips = positive(totals.due) && !isMobileMoney ? quickCashAmounts(totals.due, literalList(bindings.quick_cash)) : []
  // Cash short after a failed confirm: the field turns red and says how much is missing.
  const short = !isMobileMoney && tried && !totals.covered
  const ready = Boolean(identity && payment && method && cart.items.length && (!stkAttempt || isSTK) && (!linkAttempt || isPaymentLink))
  // F2 cash, F3 mobile money (only when the view offers it). Capture phase: these keys mean payment only while this step is open.
  const cashMethod = methods.find((name) => name !== MANUAL_METHOD) ?? ''
  const mobileShown = methods.includes(MANUAL_METHOD)
  const paymentCheck = (isSTK && Boolean(stkAttempt)) || (isPaymentLink && Boolean(linkAttempt)) || status.kind === 'payment_pending' || status.kind === 'payment_unknown'
  const linkPurpose = payment && reservedSaleNumber
    ? `${payment.source_doctype} ${reservedSaleNumber}`
    : payment?.source_doctype ?? 'Payment'
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const choice = event.key === 'F2' ? cashMethod : event.key === 'F3' && mobileShown ? MANUAL_METHOD : ''
      if (!choice || event.defaultPrevented) return
      event.preventDefault()
      setPicked(choice)
      setTried(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [cashMethod, mobileShown])

  const lastReceipt = useLastReceipt(cart.scopeKey)
  const newSale = () => {
    clearStkPaymentAttempt(identity)
    clearPaymentLinkAttempt(identity)
    localStorage.removeItem(`undakit.pending-payment-sale:v1:${identity}`)
    localStorage.removeItem(`undakit.pending-payment-sale:v1:${identity}:snapshot`)
    clearPublishedOperationIntent(localStorage, `${identity}:begin-payment-sale`)
    cart.clearCart(); setPayments([]); setEntry(''); setCode(''); setPhone(''); setCollectionMode('manual'); setStkAttempt(null); setStatus({ kind: 'idle' })
    setLinkAttempt(null); setLinkCopyStatus('idle')
    document.querySelector<HTMLInputElement>('[data-component-type="scanner_input"] input, [data-component-type="product_finder"] input')?.focus()
    window.dispatchEvent(new Event(NEW_SALE_EVENT))
  }
  const settle = (receipt: OperationReceipt, change: string, paid: TenderPayment[]) => {
    if (receipt.status === 'accepted' || receipt.status === 'running' || receipt.status === 'outcome_unknown') {
      setStatus({ kind: 'failed', message: 'The payment is not confirmed yet. Tap Complete again to check; it will not be recorded twice.' })
      return
    }
    clearPublishedOperationIntent(localStorage, identity)
    if (receipt.status !== 'completed') {
      if (!isSTK && !isPaymentLink) attemptId(identity, true)
      setStatus({ kind: 'failed', message: `${'error' in receipt ? receipt.error.message : 'The payment was not recorded.'} The cart is kept.` })
      return
    }
    clearStkPaymentAttempt(identity)
    clearPaymentLinkAttempt(identity)
    setStkAttempt(null)
    setLinkAttempt(null)
    attemptId(identity, true)
    manualScope(identity, true)
    const output = operationOutput(receipt.output)
    const confirmed = operationTotal(output, operation?.presentation.line_entry?.total_output ?? 'total')
    // The receipt keeps the lines and payments; the cart closes now so a reload cannot sell it twice.
    useReceiptStore.getState().save(cart.scopeKey, buildReceiptSnapshot({
      operationRef: receipt.operation_ref, executionId: receipt.execution_id, reference: typeof output.reference === 'string' ? output.reference : '',
      total: String(confirmed ?? total), change, items: cart.items, payments: paid.map((line) => ({ method: line.method, amount: line.amount })),
    }))
    // The products of this sale feed the finder's Recent list on this device.
    recordRecentSales(cart.scopeKey, cart.items.map((item) => lineId(item)))
    cart.settle(); setPayments([]); setEntry(''); setCode(''); setStatus({ kind: 'idle' })
    window.dispatchEvent(new CustomEvent('undakit:operation-completed', { detail: { component: config.id, receipt } }))
  }

  async function complete(final: TenderPayment[], change: string) {
    if (busy.current || !ready || !catalog || !operation?.payment || !paymentOperation?.payment || !payment) return
    busy.current = true; setStatus({ kind: 'busy' })
    let stkSubmissionStarted = false
    let paymentLinkRequestStarted = false
    let paymentLinkConfirmed = false
    let saleOperationStarted = false
    const paymentContract = isMobileMoney ? payment : operation.payment
    const intentOperation = isMobileMoney ? paymentOperation : operation
    const scoped = api.forBusinessScope(catalog.business_scope)
    try {
      // The open sale's reserved number: record_sale settles a held sale under it, or creates the sale under it.
      const pendingSaleKey = `undakit.pending-payment-sale:v1:${identity}`
      const pendingSaleSnapshotKey = `${pendingSaleKey}:snapshot`
      let pendingSale = localStorage.getItem(pendingSaleKey) ?? undefined
      let saleNumber = pendingSale ?? useSaleNumberStore.getState().slot(cart.scopeKey).current
      if (isMobileMoney) {
        if (!beginPaymentOperation || !catalog || !operation.presentation.line_entry) throw new Error('Pending Sale setup is not available. Refresh the POS configuration.')
        const beginSchema = inputSchemaFor(catalog, beginPaymentOperation)
        const beginInput = pendingSaleInput({ schema: beginSchema, lineEntry: operation.presentation.line_entry, items: cart.items, context: tenderContext(config.context, resources), currency })
        const snapshot = JSON.stringify(beginInput)
        if (pendingSale) {
          if (localStorage.getItem(pendingSaleSnapshotKey) !== snapshot) throw new Error('This pending Sale belongs to different cart details. Restore those items before retrying payment.')
        } else {
          const beginIdentity = `${identity}:begin-payment-sale`
          const beginIntent = await acquirePublishedOperationIntent(localStorage, beginIdentity, beginPaymentOperation.operation_ref, beginInput)
          const beginScope = api.forBusinessScope(catalog.business_scope)
          let begun: OperationReceipt
          if (beginIntent.recovered) {
            try { begun = await beginScope.lookupPublishedOperation(beginPaymentOperation, beginIntent.intent.idempotencyKey) }
            catch (error) {
              if (!(error instanceof UndakitApiError && error.code === 'module.operation_receipt_not_found')) throw error
              begun = await beginScope.executePublishedOperation(beginPaymentOperation, beginInput, beginIntent.intent.idempotencyKey)
            }
          } else begun = await beginScope.executePublishedOperation(beginPaymentOperation, beginInput, beginIntent.intent.idempotencyKey)
          if (begun.status !== 'completed') throw new Error('Undakit is still creating the pending Sale. Check again before starting payment.')
          const begunRef = operationOutput(begun.output).reference
          if (typeof begunRef !== 'string' || !begunRef) throw new Error('Undakit did not return the pending Sale number.')
          pendingSale = begunRef
          saleNumber = begunRef
          localStorage.setItem(pendingSaleKey, begunRef)
          localStorage.setItem(pendingSaleSnapshotKey, snapshot)
          useSaleNumberStore.getState().setCurrent(cart.scopeKey, begunRef)
        }
      }
      const salePurpose = saleNumber ? `${payment.source_doctype} ${saleNumber}` : linkPurpose
      const input = tenderInput({ schema, lineEntry: operation.presentation.line_entry, payment: paymentContract, items: cart.items, payments: final, context: tenderContext(config.context, resources), currency, saleNumber })
      const saved = readPendingPublishedOperationIntent(localStorage, identity)
      if (saved) {
        const receiptOperation = (isSTK || isPaymentLink) ? (settlePaymentOperation ?? operation) : operation
        const found = await scoped.lookupPublishedOperation(receiptOperation, saved.idempotencyKey)
          .catch((error: unknown) => { if (error instanceof UndakitApiError && error.code === 'module.operation_receipt_not_found') return null; throw error })
        if (found) { settle(found, change, final); return }
      }
      const lines = input[payment.lines_field] as Record<string, unknown>[]
      let paymentSession = attemptId(identity)
      if (isSTK) {
        const stkLine = lines.find((line) => line.collection_mode === 'stk')
        const requestedAmount = String(stkLine?.[payment.amount_field] ?? '')
        if (!saleNumber) {
          setStatus({ kind: 'failed', message: 'Undakit did not return a pending Sale reference. No M-Pesa prompt was sent.' })
          return
        }
        if (stkAttempt && (stkAttempt.account_id !== account || stkAttempt.phone !== phone || stkAttempt.source_id !== saleNumber || stkAttempt.amount !== requestedAmount)) {
          setStatus({ kind: 'payment_unknown', message: 'The open prompt belongs to the earlier Sale details. Restore those details and check its status before retrying.' })
          return
        }
        const attempt = stkAttempt ?? { session_id: paymentSession, account_id: account, phone, source_id: saleNumber, amount: requestedAmount }
        if (!writeStkPaymentAttempt(identity, attempt)) {
          setStatus({ kind: 'failed', message: 'This browser cannot safely remember the M-Pesa attempt. Enable session storage and try again.' })
          return
        }
        setStkAttempt(attempt)
        paymentSession = attempt.session_id
      }
      if (linkAttempt && !isPaymentLink) {
        setStatus({ kind: 'payment_unknown', message: 'An earlier payment link is still unresolved. Check it before completing this Sale another way.' })
        return
      }
      if (isPaymentLink) {
        const linkLineIndex = lines.findIndex((line) => line.collection_mode === 'link')
        const linkLine = lines[linkLineIndex]
        const requestedAmount = String(linkLine?.[payment.amount_field] ?? '')
        if (!saleNumber) {
          setStatus({ kind: 'failed', message: 'Undakit did not return a pending Sale reference. No payment link was created.' })
          return
        }
        if (linkAttempt && (linkAttempt.account_id !== account || linkAttempt.source_id !== saleNumber || linkAttempt.amount !== requestedAmount || linkAttempt.purpose !== salePurpose)) {
          setStatus({ kind: 'payment_unknown', message: 'The open payment link belongs to the earlier Sale details. Restore those details and check its status before retrying.' })
          return
        }
        const attempt = linkAttempt ?? {
          session_id: paymentSession, account_id: account, source_id: saleNumber,
          amount: requestedAmount, purpose: salePurpose,
        }
        if (!writePaymentLinkAttempt(identity, attempt)) {
          setStatus({ kind: 'failed', message: 'This browser cannot safely remember the payment link. Enable session storage and try again.' })
          return
        }
        setLinkAttempt(attempt)
        paymentSession = attempt.session_id
        paymentLinkRequestStarted = true
        let linkIntent: Awaited<ReturnType<typeof getPaymentIntent>>
        if (linkAttempt?.intent_id) {
          linkIntent = await getPaymentIntent(linkAttempt.intent_id)
        } else {
        const created = await createPaymentLink({
            provider: 'daraja', amount: requestedAmount, currency,
            source_doctype: payment.source_doctype, source_id: saleNumber,
            operation_ref: paymentOperation.operation_ref, payment_method_id: account, purpose: salePurpose,
          }, paymentLinkKey(attempt.session_id))
          const updatedAttempt: PendingPaymentLinkAttempt = {
            ...attempt, intent_id: created.id,
            ...(created.payment_url ? { payment_url: created.payment_url } : {}),
            ...(created.expires_at ? { expires_at: created.expires_at } : {}),
          }
          writePaymentLinkAttempt(identity, updatedAttempt)
          setLinkAttempt(updatedAttempt)
          linkIntent = created
        }
        if (linkIntent.state === 'confirmed') paymentLinkConfirmed = true
        if (linkLineIndex >= 0) lines[linkLineIndex] = { ...linkLine, [payment.reference_field]: linkIntent.id }
        if (['created', 'submitting', 'pending'].includes(linkIntent.state)) {
          setStatus({ kind: 'payment_pending', message: linkIntent.state === 'created'
            ? 'Payment link created. Share it with the customer, then check its status. The Sale will wait for confirmation.'
            : 'Payment is still in progress. Check its status again; the Sale will wait for confirmation.' })
          return
        }
        if (linkIntent.state === 'unknown') {
          setStatus({ kind: 'payment_unknown', message: 'The link payment result is uncertain. Check its status before completing the Sale.' })
          return
        }
        if (['failed', 'cancelled', 'expired'].includes(linkIntent.state)) {
          clearPaymentLinkAttempt(identity)
          setLinkAttempt(null)
          attemptId(identity, true)
          setStatus({ kind: 'failed', message: linkIntent.failure_reason || 'The linked payment did not complete. Create a new link to retry.' })
          return
        }
      }
      if (stkAttempt && !isSTK) {
        setStatus({ kind: 'payment_unknown', message: 'An earlier M-Pesa prompt is still unresolved. Check it before completing this Sale another way.' })
        return
      }
      stkSubmissionStarted = isSTK
      const resolved = await resolvePaymentIntents({ lines, sessionId: paymentSession, manualScope: manualScope(identity), currency, operationRef: intentOperation.operation_ref, payment: paymentContract, sourceId: saleNumber })
      if (resolved.pending.length) {
        setStatus({ kind: 'payment_pending', message: isSTK
          ? 'The M-Pesa prompt was sent. Waiting for the customer to approve it. Tap Check payment to refresh; the sale will wait for confirmation.'
          : 'Payment is still in progress. Check its status again; the Sale will wait for confirmation.' })
        return
      }
      if (resolved.unknown.length) {
        setStatus({ kind: 'payment_unknown', message: 'The payment submission result is uncertain. Check its status before starting another prompt.' })
        return
      }
      if (resolved.failed.length) {
        if (isSTK) {
          clearStkPaymentAttempt(identity)
          setStkAttempt(null)
          attemptId(identity, true)
        }
        setStatus({ kind: 'failed', message: `Payment failed (${resolved.failed.join(', ')})` })
        return
      }
      input[paymentContract.lines_field] = resolved.lines
      if ((isSTK || isPaymentLink) && saleNumber) input.sale = saleNumber
      const finalOperation = pendingSale ? (settlePaymentOperation ?? operation) : operation
      const finalRef = finalOperation.operation_ref
      const acquire = () => acquirePublishedOperationIntent(localStorage, identity, finalRef, input)
      // A saved attempt with a different cart has no recorded result (checked above), so it is replaced.
      const { intent } = await acquire().catch(() => { clearPublishedOperationIntent(localStorage, identity); return acquire() })
      saleOperationStarted = true
      settle(await scoped.executePublishedOperation(finalOperation, input, intent.idempotencyKey), change, final)
    } catch (error) {
      // A refusal is final for this attempt: the next one gets new keys.
      const definitelyRejected = error instanceof UndakitApiError && [400, 401, 403, 422].includes(error.status)
      if (definitelyRejected && (!isSTK || error.status !== 409)) {
        clearPublishedOperationIntent(localStorage, identity)
        if (isSTK) { clearStkPaymentAttempt(identity); setStkAttempt(null) }
        attemptId(identity, true)
      }
      if (isSTK && stkSubmissionStarted && !definitelyRejected) {
        setStatus({ kind: 'payment_unknown', message: 'The payment result could not be confirmed. Check the same attempt again before starting another prompt.' })
        return
      }
      if (isPaymentLink && paymentLinkRequestStarted && !paymentLinkConfirmed && !saleOperationStarted && !definitelyRejected) {
        setStatus({ kind: 'payment_unknown', message: 'The link request result is uncertain. Check the same link attempt again before creating another.' })
        return
      }
      // A refused account may have been disabled since the list loaded.
      if (error instanceof UndakitApiError && error.status === 400 && final.some((line) => line.account)) paymentAccounts.refresh()
      setStatus({ kind: 'failed', message: tenderFailureMessage(error) })
    } finally {
      busy.current = false
    }
  }

  if (cart.settled && lastReceipt) return <SaleReceipt receipt={lastReceipt} onDone={newSale} />

  const pending = status.kind === 'busy'
  const finalPayments = positive(totals.applied) ? [...payments, tender(totals.applied)] : payments
  const confirm = () => {
    if (!ready || pending || (missingCode && positive(totals.applied))) return
    // Cash short of the total says how much is missing and keeps the sale open.
    if (!totals.covered) { setTried(true); return }
    void complete(finalPayments, change)
  }
  const confirmLabel = paymentCheck ? 'Check payment' : isSTK ? 'Send M-Pesa prompt' : payments.length ? `Complete ${money(total)}` : method ? `Confirm ${method.toLowerCase()} payment` : 'Confirm payment'
  const copyPaymentLink = async () => {
    if (!linkAttempt?.payment_url) return
    try {
      await navigator.clipboard.writeText(linkAttempt.payment_url)
      setLinkCopyStatus('copied')
    } catch { setLinkCopyStatus('failed') }
  }
  const primaryLabel = isPaymentLink ? (paymentCheck ? 'Check payment' : 'Create payment link') : confirmLabel
  return (
    <section aria-label={config.label || 'Payment'} className="flex min-h-0 flex-1 flex-col gap-3.5">
      {/* The total is in the step's top row; the balance is shown only once a part is paid. */}
      {payments.length > 0 && (
        <div>
          <p className="text-sm text-ws-ink-3">Balance due</p>
          <p data-testid="tender-due" className="text-[32px] font-bold tabular-nums">{money(totals.due)}</p>
        </div>
      )}
      {payments.length > 0 && (
        <ul className="divide-y rounded-md border text-base">
          {payments.map((line, index) => (
            <li key={`${line.method}-${index}`} className="flex items-center gap-2 px-3">
              <span className="flex-1">{line.method}{line.code && <span className="ml-2 font-mono text-sm text-muted-foreground">{line.code}</span>}</span>
              <span className="font-semibold tabular-nums">{money(line.amount)}</span>
              <Button type="button" variant="quiet" size="icon" aria-label={`Remove ${line.method} ${line.amount}`} disabled={pending} onClick={() => setPayments(payments.filter((_, at) => at !== index))}><X className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
      )}
      {/* One method leaves no choice to make: the switch is not drawn, only that method's form. */}
      {methods.length > 1 && (
        <div className={cn('grid gap-2', methods.length === 2 ? 'grid-cols-2' : 'grid-cols-3')} role="group" aria-label="Payment method">
          {methods.map((name) => (
            <Button
              key={name} type="button" variant="secondary" aria-pressed={name === method} disabled={pending || paymentCheck}
              className={cn('h-16 min-h-16 rounded-xl border-2 text-sm font-bold', name === method ? 'border-ws-accent bg-ws-sel' : 'border-ws-line-2 bg-ws-paper')}
              onClick={() => { setPicked(name); setTried(false); setStatus({ kind: 'idle' }) }}
            >
              {name}
            </Button>
          ))}
        </div>
      )}
      {isMobileMoney && <ManualPaymentEntry accounts={paymentAccounts.accounts} account={account} code={code} phone={phone} mode={collectionMode} disabled={pending || paymentCheck} error={status.kind === 'failed' ? status.message : undefined} onAccount={setAccountPick} onCode={setCode} onPhone={setPhone} onMode={(mode) => { setCollectionMode(mode); setStatus({ kind: 'idle' }) }} />}
      {isPaymentLink && (
        <div className="space-y-2 rounded-xl border bg-ws-surface-2 p-3" aria-label="Payment link details">
          <p className="font-semibold">{businessName}</p>
          <p className="text-sm text-ws-ink-2">For: {linkAttempt?.purpose ?? linkPurpose}</p>
          {linkAttempt?.payment_url ? (
            <>
              <a className="break-all text-sm underline" href={linkAttempt.payment_url} target="_blank" rel="noreferrer">{linkAttempt.payment_url}</a>
              {linkAttempt.expires_at && <p className="text-xs text-ws-ink-3">Expires: {linkAttempt.expires_at}</p>}
              <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => void copyPaymentLink()}>
                {linkCopyStatus === 'copied' ? 'Link copied' : linkCopyStatus === 'failed' ? 'Copy failed' : 'Copy payment link'}
              </Button>
            </>
          ) : <p className="text-sm text-ws-ink-2">Create a link to share with the customer. The Sale stays open until payment is confirmed.</p>}
        </div>
      )}
      <div className="space-y-2">
        <p aria-hidden="true" className="text-[13px] font-semibold text-ws-ink-2">{isMobileMoney ? 'Amount' : 'Cash received'}</p>
        <MoneyInput
          key={`${isMobileMoney ? 'amount' : 'cash'}-${pick}`}
          aria-label={isMobileMoney ? 'Amount' : 'Cash received'} autoFocus={!isMobileMoney} value={isMobileMoney ? entry || totals.due : entry} currency={currency} precision={precision} disabled={pending || paymentCheck}
          prefixPlacement="inside"
          className={cn('h-[52px] rounded-xl border-2 text-[22px] font-bold focus-within:shadow-none', short ? 'border-ws-red focus-within:border-ws-red' : 'border-ws-accent focus-within:border-ws-accent')}
          onValueChange={(next) => { setEntry(next ?? ''); setTried(false) }}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); confirm() } }}
        />
        {short && (
          <p key={`short-${entry}`} ref={reveal} role="alert" className="scroll-mb-28 text-[13px] font-semibold text-ws-red">
            That’s {money(shortfall(totals.due, entry || '0'))} short of the total.
          </p>
        )}
        {!isMobileMoney && (
          <>
            <div className="flex flex-wrap gap-1.5">
              <Button type="button" variant="secondary" className="h-9 min-h-9 touch:h-11 touch:min-h-11 flex-[1_1_70px] rounded-lg text-sm font-semibold" {...shortcutProps('exact')} disabled={!ready || pending || !positive(totals.due)} onClick={() => { setEntry(totals.due); setPick((n) => n + 1) }}>Exact</Button>
              {chips.map((amount) => (
                <Button key={amount} type="button" variant="secondary" className="h-9 min-h-9 touch:h-11 touch:min-h-11 flex-[1_1_70px] rounded-lg text-sm font-semibold tabular-nums" disabled={pending} onClick={() => { setEntry(amount); setTried(false); setPick((n) => n + 1) }}>{formatDisplayNumber(amount)}</Button>
              ))}
            </div>
            <div className="flex items-baseline justify-between rounded-xl bg-ws-surface-2 px-3.5 py-3">
              <span className="text-[17px] font-bold">Change</span>
              <span data-testid="tender-change" className="text-[17px] font-bold tabular-nums">{positive(change) ? money(change) : '—'}</span>
            </div>
          </>
        )}
      </div>
      {!payment && <p className="text-sm text-destructive" role="alert">This payment step is not available to you.</p>}
      {(status.kind === 'payment_pending' || status.kind === 'payment_unknown') && <p key={status.message} ref={reveal} className="scroll-mb-28 text-sm text-ws-ink-2" role="status">{status.message}</p>}
      {status.kind === 'failed' && !isMobileMoney && <p key={status.message} ref={reveal} className="scroll-mb-28 text-sm text-destructive" role="alert">{status.message}</p>}
      <div className="mt-auto">
        <Button type="button" block busy={pending} data-shortcut="complete" className="h-[52px] min-h-[52px] text-[17px] touch:h-[52px] touch:min-h-[52px]" disabled={!ready || (missingCode && positive(totals.applied)) || missingPhone} onClick={confirm}>
          {primaryLabel}
        </Button>
      </div>
    </section>
  )
}
