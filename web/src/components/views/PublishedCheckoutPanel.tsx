import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ViewComponentProps } from './registry'
import { Button } from './StudioPrimitives'
import { useScopedCart } from '@/lib/cart-store'
import { Banknote, CreditCard, Smartphone, Loader2 } from 'lucide-react'
import { formatCurrency, useSiteSettings } from '@/lib/site-settings'
import { useAuthStore } from '@/lib/auth-store'
import { useBusinessCatalog } from '@/lib/business-catalog-context'
import { api } from '@/lib/api/client'
import { checkoutInput, checkoutIsConfirmed, checkoutOutcomeStates } from '@/lib/checkout'
import { checkoutStorageKey, clearPendingCheckout, readPendingCheckout, writePendingCheckout, type PendingCheckoutIntent } from '@/lib/payment-session'
import { navigationQueryKey } from '@/lib/api/system'
import type { OperationReceipt } from '@/generated/engine-v2'
import { toast } from '@/components/ui/toast'
import { useSaleNumberStore } from '@/lib/till-numbers'

const PAYMENT_ICONS: Record<string, ReactNode> = {
  cash: <Banknote className="h-5 w-5" />,
  card: <CreditCard className="h-5 w-5" />,
  mobile_money: <Smartphone className="h-5 w-5" />,
  mobile: <Smartphone className="h-5 w-5" />,
  mpesa: <Smartphone className="h-5 w-5" />,
}

export function PublishedCheckoutPanel({ config }: ViewComponentProps) {
  const catalog = useBusinessCatalog()
  const { data: settings } = useSiteSettings()
  const user = useAuthStore((state) => state.user)
  const actorId = user?.name ?? ''
  const currency = settings?.currency || 'KES'
  const { items, total, clearCart, scopeKey } = useScopedCart()
  const cartTotal = total()
  const checkoutRef = config.bindings?.checkout_operation_ref || ''
  const operation = catalog?.published_operations.find((entry) => entry.operation_ref === checkoutRef && entry.checkout)
  const methods = (config.bindings?.methods || '').split(',').map((method) => method.trim()).filter(Boolean)
  const siteRoute = navigationQueryKey()[1]
  const storageKey = useMemo(() => catalog && checkoutRef && actorId
    ? checkoutStorageKey(siteRoute, config.id, actorId, catalog.business_scope, checkoutRef)
    : '', [catalog, config.id, checkoutRef, siteRoute, actorId])
  const [pendingState, setPendingState] = useState<{ key: string; intent: PendingCheckoutIntent } | null>(() => {
    if (!storageKey) return null
    const intent = readPendingCheckout(storageKey)
    return intent ? { key: storageKey, intent } : null
  })
  const pending = pendingState?.key === storageKey
    ? pendingState.intent
    : storageKey ? readPendingCheckout(storageKey) : null
  const setPending = (intent: PendingCheckoutIntent | null) => setPendingState(intent && storageKey ? { key: storageKey, intent } : null)
  const [receiptState, setReceiptState] = useState<{ key: string; value: OperationReceipt | null } | null>(null)
  const receipt = receiptState?.key === storageKey ? receiptState.value : null
  const setReceipt = (value: OperationReceipt | null) => setReceiptState({ key: storageKey, value })
  const [selectedMethod, setSelectedMethod] = useState('')
  const [phone, setPhone] = useState('')
  const [processing, setProcessing] = useState(false)
  const [errorState, setErrorState] = useState<{ key: string; value: string } | null>(null)
  const error = errorState?.key === storageKey ? errorState.value : ''
  const setError = (value: string) => setErrorState({ key: storageKey, value })
  const [storageError, setStorageError] = useState(false)
  const [lookupState, setLookupState] = useState<{ key: string; value: boolean } | null>(null)
  const lookupComplete = lookupState?.key === storageKey && lookupState.value
  const setLookupComplete = (value: boolean) => setLookupState({ key: storageKey, value })
  const autoLookupStarted = useRef('')
  const submitLock = useRef(false)

  const lookup = async (intent: PendingCheckoutIntent) => {
    if (!catalog || !operation) return
    setProcessing(true)
    setError('')
    try {
      const result = await api.forBusinessScope(catalog.business_scope).lookupPublishedOperation(operation, intent.idempotency_key)
      setReceipt(result)
      setLookupComplete(true)
      if (checkoutIsConfirmed(result, operation)) {
        clearCart()
        clearPendingCheckout(storageKey)
        setPending(null)
        toast.show({ message: 'Checkout outcomes are confirmed by the Engine.' })
      } else if (result.status === 'rejected' || result.status === 'conflict' || result.status === 'failed') {
        clearPendingCheckout(storageKey)
        setPending(null)
      }
    } catch (lookupError) {
      setLookupComplete(true)
      setError(lookupError instanceof Error ? lookupError.message : 'The previous checkout could not be looked up.')
    } finally {
      setProcessing(false)
    }
  }

  useEffect(() => {
    if (!pending || !operation || !catalog || autoLookupStarted.current === storageKey) return
    autoLookupStarted.current = storageKey
    void lookup(pending)
    // The recovery intent is fixed for this mount; do not repeat lookup after its state updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, operation, catalog, storageKey])

  const submit = async (method: string) => {
    if (!catalog || !operation || operation.availability !== 'available' || !storageKey || pending || items.length === 0 || submitLock.current) return
    submitLock.current = true
    setProcessing(true)
    setError('')
    try {
      let input: Record<string, unknown>
      try {
        input = checkoutInput(catalog, operation, items, currency, method, config.bindings || {}, phone, useSaleNumberStore.getState().slot(scopeKey).current)
      } catch (inputError) {
        setError(inputError instanceof Error ? inputError.message : 'The checkout input does not match its owner contract.')
        return
      }
      const intent: PendingCheckoutIntent = {
        operation_ref: operation.operation_ref,
        idempotency_key: crypto.randomUUID(),
        created_at: new Date().toISOString(),
      }
      if (!writePendingCheckout(storageKey, intent)) {
        setStorageError(true)
        setError('This browser cannot safely preserve the checkout intent. Enable session storage before charging.')
        return
      }
      setStorageError(false)
      autoLookupStarted.current = storageKey
      setPending(intent)
      setSelectedMethod(method)
      try {
        const result = await api.forBusinessScope(catalog.business_scope).executePublishedOperation(operation, input, intent.idempotency_key)
        setReceipt(result)
        setLookupComplete(true)
        if (checkoutIsConfirmed(result, operation)) {
          clearCart()
          clearPendingCheckout(storageKey)
          setPending(null)
          toast.show({ message: 'Checkout outcomes are confirmed by the Engine.' })
        } else if (result.status === 'rejected' || result.status === 'conflict' || result.status === 'failed') {
          clearPendingCheckout(storageKey)
          setPending(null)
        }
      } catch (submitError) {
        // The request may have reached Engine. Keep this key and require lookup.
        setError(submitError instanceof Error ? `${submitError.message} The result may be unknown; check the original intent before starting another checkout.` : 'The result may be unknown; check the original intent before starting another checkout.')
        setLookupComplete(false)
      }
    } finally {
      setProcessing(false)
      submitLock.current = false
    }
  }

  const outcomes = receipt && operation ? checkoutOutcomeStates(receipt, operation) : []
  const terminalOutcomes = operation?.checkout?.outcomes.filter((outcome) => outcome.kind !== 'payment_initiated') ?? []
  const confirmed = Boolean(receipt && operation && checkoutIsConfirmed(receipt, operation))
  const showRecovery = Boolean(pending && (!receipt || !confirmed))
  const unavailableMessage = !catalog
    ? 'The authorized Engine catalog is unavailable. Checkout is disabled.'
    : !actorId
      ? 'The authenticated actor identity is unavailable. Checkout is disabled.'
    : !checkoutRef
      ? 'This view has no Engine-validated checkout operation binding.'
      : !operation
        ? 'The bound checkout operation is not available in the current authorized catalog.'
        : !operation.checkout?.outcomes.length || terminalOutcomes.length === 0
          ? 'The owner operation has no terminal checkout outcome mapping. Checkout is disabled.'
          : operation.availability !== 'available'
            ? `Checkout is ${operation.availability}.`
            : ''

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Checkout</h3>
        <span className="text-lg font-bold">{formatCurrency(cartTotal, currency)}</span>
      </div>
      <p className="text-xs text-muted-foreground">Cart totals are estimates until the owner operation reports authoritative outcomes.</p>
      {unavailableMessage && <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm" role="status">{unavailableMessage}</p>}
      {storageError && <p className="text-xs text-destructive" role="alert">Checkout is disabled because the intent key could not be saved.</p>}
      {error && <p className="text-xs text-destructive" role="alert">{error}</p>}
      {methods.length === 0 && <p className="text-sm text-muted-foreground">No payment methods are configured for this checkout view.</p>}
      <div className="grid grid-cols-3 gap-2">
        {methods.map((method) => (
          <Button key={method} variant="outline" className="flex h-auto flex-col items-center gap-1 py-3" disabled={!operation || operation.availability !== 'available' || Boolean(unavailableMessage) || items.length === 0 || processing || Boolean(pending)} onClick={() => setSelectedMethod(method)}>
            {processing && selectedMethod === method ? <Loader2 className="h-5 w-5 animate-spin" /> : PAYMENT_ICONS[method.toLowerCase()] || <Banknote className="h-5 w-5" />}
            <span className="text-xs capitalize">{method.replace('_', ' ')}</span>
          </Button>
        ))}
      </div>
      {selectedMethod && !pending && (
        <div className="space-y-2 rounded-md bg-muted/40 p-3">
          {operation?.checkout?.input.customer_phone && <label htmlFor="checkout-customer-phone" className="block text-sm font-medium">Customer phone<input id="checkout-customer-phone" type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>}
          <Button className="w-full" disabled={processing || !storageKey || !operation || items.length === 0} onClick={() => void submit(selectedMethod)}>{processing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Submit checkout intent</Button>
        </div>
      )}
      {receipt && operation && (
        <section className="space-y-2 rounded-md border p-3" aria-label="Checkout outcome">
          <p className="text-sm font-medium">Operation: {receipt.status} · {receipt.execution_id}</p>
          {outcomes.map((outcome) => <p key={outcome.kind} className="text-sm">{outcome.kind.replaceAll('_', ' ')}: <span className="font-medium">{outcome.status}</span>{outcome.reference ? ` · ${outcome.reference}` : ''}</p>)}
          {receipt.status === 'completed' && !confirmed && <p className="text-xs text-amber-700" role="status">The operation completed, but its declared terminal business outcomes are not all confirmed. The cart is retained.</p>}
          {confirmed && <p className="text-xs text-green-700" role="status">Declared terminal business outcomes are confirmed.</p>}
        </section>
      )}
      {showRecovery && pending && (
        <div className="space-y-2 rounded-md border border-amber-500/40 p-3">
          {!lookupComplete && <p className="text-sm" role="status">Recovering the previous checkout intent…</p>}
          <p className="text-xs text-muted-foreground">Intent {pending.idempotency_key} · {pending.created_at}</p>
          <Button variant="outline" disabled={processing || !operation} onClick={() => void lookup(pending)}>Look up previous result</Button>
        </div>
      )}
    </div>
  )
}
