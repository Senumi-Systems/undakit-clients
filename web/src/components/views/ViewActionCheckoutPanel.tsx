import { useRef, useState, type ReactNode } from 'react'
import { useQueries } from '@tanstack/react-query'
import type { ViewComponentProps } from './registry'
import { findExistingRecord, identifyingFilters } from './prerequisite-records'
import { Button } from './StudioPrimitives'
import { useScopedCart } from '@/lib/cart-store'
import { readSessionValue, writeSessionValue } from '@/lib/browser-storage'
import { Banknote, CreditCard, Smartphone, Loader2 } from 'lucide-react'
import { formatCurrency, useSiteSettings } from '@/lib/site-settings'
import { useAuthStore } from '@/lib/auth-store'
import { toast } from '@/components/ui/toast'
import { UndakitApiError } from '@/lib/api/client'
import { saleFailureMessage, validatePOSCart } from './payment-feedback'

const PAYMENT_ICONS: Record<string, ReactNode> = {
  cash: <Banknote className="h-5 w-5" />,
  card: <CreditCard className="h-5 w-5" />,
  mobile_money: <Smartphone className="h-5 w-5" />,
  mobile: <Smartphone className="h-5 w-5" />,
  mpesa: <Smartphone className="h-5 w-5" />,
}

export function ViewActionCheckoutPanel(props: ViewComponentProps) {
  const { config, onAction } = props
  const { data: settings } = useSiteSettings()
  const { user } = useAuthStore()
  const currency = settings?.currency || 'KES'
  const [processing, setProcessing] = useState(false)
  const [selectedMethod, setSelectedMethod] = useState<string | null>(null)
  const [phoneNumber, setPhoneNumber] = useState('')
  const [operationId, setOperationId] = useState('')
  const [paymentStatus, setPaymentStatus] = useState('')
  const [phoneError, setPhoneError] = useState('')
  const [saleError, setSaleError] = useState('')
  const prerequisiteActions = (config.actions || []).filter((action) => action.type === 'create_record' && action.config?.context_field)
  const transactionAction = config.actions?.find((action) => action.type === 'create_transaction')
  const [prerequisiteRecords, setPrerequisiteRecords] = useState<Record<string, string>>(() => {
    try { return JSON.parse(readSessionValue(workflowSessionKey()) || '{}') } catch { return {} }
  })
  const [prerequisiteInputs, setPrerequisiteInputs] = useState<Record<string, string>>({})
  const [creatingPrerequisites, setCreatingPrerequisites] = useState(false)
  const checkoutAttempt = useRef<{ signature: string; key: string; createdAt: string } | null>(null)
  const { items, total, clearCart } = useScopedCart()
  const cartTotal = total()

  const methods = decodeBinding(config.bindings?.methods).split(',').map((method: string) => method.trim()).filter(Boolean)
  const comingSoonMethods = decodeBinding(config.bindings?.coming_soon_methods).split(',').map((method: string) => method.trim()).filter(Boolean)
  const hasOnlineMobilePayment = config.actions?.some((action) => action.type === 'initiate_external_operation') ?? false
  const requiredRecordFields = ((transactionAction?.config?.required_related_status || []) as Array<Record<string, unknown>>)
    .map((entry) => String(entry.record_field || '')).filter(Boolean)
  const setupFields = prerequisiteActions.map((action) => String(action.config?.context_field || '')).filter(Boolean)
  const prerequisiteFields = [...new Set([...requiredRecordFields, ...setupFields])]
  // A prerequisite created before a reload is still open on the server: look it
  // up by the values its create action fixed, before offering to create one.
  const bindings = Object.fromEntries(Object.entries(config.bindings ?? {}).map(([key, value]) => [key, decodeBinding(value)]))
  const existingLookups = useQueries({
    queries: prerequisiteActions.map((action) => {
      const doctype = String(action.config?.target_doctype ?? '')
      const fields = (action.config?.fields ?? {}) as Record<string, unknown>
      const matchFields = Array.isArray(action.config?.match_fields) ? action.config.match_fields.map(String) : undefined
      const filters = identifyingFilters({ fields, bindings, actor: user?.name ?? '', matchFields })
      return {
        queryKey: ['prerequisite-record', doctype, filters],
        queryFn: () => findExistingRecord(doctype, filters),
        enabled: Boolean(doctype) && filters.length > 0,
      }
    }),
  })
  const existingRecords: Record<string, string> = Object.fromEntries(prerequisiteActions.flatMap((action, index) => {
    const field = String(action.config?.context_field ?? '')
    const name = existingLookups[index]?.data
    return field && name ? [[field, name]] : []
  }))
  const lookingUpRecords = existingLookups.some((lookup) => lookup.isLoading)
  const valueForRecord = (field: string): string => {
    if (prerequisiteRecords[field]) return prerequisiteRecords[field]
    if (existingRecords[field]) return existingRecords[field]
    return decodeBinding(config.bindings?.[field])
  }
  const missingPrerequisites = prerequisiteFields.filter((field) => !valueForRecord(field))
  const prerequisitesReady = missingPrerequisites.length === 0
  const setupPending = lookingUpRecords && !prerequisitesReady
  const readyLabel = prerequisitesReady ? 'Workflow setup complete' : 'Workflow setup required'
  const setupStatus = setupPending ? 'Checking workflow setup…' : readyLabel

  const transactionContext = (method: string) => ({
    cart: items,
    customer: decodeBinding(config.bindings?.customer),
    cashier: user?.name || '',
    register: decodeBinding(config.bindings?.register),
    ...Object.fromEntries(prerequisiteFields.map((field) => [field, valueForRecord(field)])),
    invoice_date: decodeBinding(config.bindings?.invoice_date) || new Date().toISOString().slice(0, 10),
    due_date: decodeBinding(config.bindings?.due_date) || new Date().toISOString().slice(0, 10),
    customer_name: decodeBinding(config.bindings?.customer_name),
    ...(isMobilePayment(method) ? { customer_phone: phoneNumber.trim() } : {}),
    payment_status: decodeBinding(config.bindings?.payment_status) || 'Paid',
    payment_method: normalizePaymentMethod(method),
    total: cartTotal,
  })

  const completeSale = async (method: string, externalOperation?: string) => {
    setSaleError('')
    const cartValidationMessage = validatePOSCart(items)
    if (cartValidationMessage) {
      setSaleError(cartValidationMessage)
      toast.show({ message: cartValidationMessage })
      return
    }
    if (!prerequisitesReady) {
      setSaleError('Complete the configured setup before continuing.')
      return
    }
    const action = config.actions?.find((item) => item.type === 'create_transaction' && (externalOperation ? item.config?.requires_operation_status : !item.config?.requires_operation_status))
    if (!action) {
      setSaleError('Sale completion is not configured for this screen.')
      return
    }
    const signature = JSON.stringify({
      lines: items.map((item: any) => [item.name || item.product, item.quantity, item.rate]),
      method,
      register: decodeBinding(config.bindings?.register),
      prerequisites: prerequisiteFields.map((field) => [field, valueForRecord(field)]),
      externalOperation: externalOperation || '',
    })
    if (!checkoutAttempt.current || checkoutAttempt.current.signature !== signature) {
      checkoutAttempt.current = { signature, key: crypto.randomUUID(), createdAt: new Date().toISOString() }
    }
    const attempt = checkoutAttempt.current
    const configuredFields = (action.config?.fields || {}) as Record<string, unknown>
    const resolvedFields = Object.fromEntries(Object.entries(configuredFields).map(([field, value]) => [
      field,
      value === '$now' ? attempt.createdAt : value === '$today' ? attempt.createdAt.slice(0, 10) : value,
    ]))
    const context: Record<string, unknown> = {
      ...transactionContext(method),
      ...resolvedFields,
      ...(externalOperation ? { external_operation: externalOperation } : {}),
      _idempotency_key: attempt.key,
    }
    const referenceField = String(action.config?.reference_field || '')
    if (referenceField && (context[referenceField] === undefined || context[referenceField] === '')) {
      const prefix = String(action.config?.reference_prefix || 'TXN')
      context[referenceField] = `${prefix}-${attempt.key.replace(/-/g, '').slice(0, 20).toUpperCase()}`
    }
    try {
      const result = await onAction(action.id, context)
      const record = result && typeof result === 'object' && 'data' in result
        ? (result as { data?: unknown }).data
        : result
      const totalField = String(action.config?.totals?.total_field || '')
      const savedAmount = record && typeof record === 'object' && totalField
        ? Number((record as Record<string, unknown>)[totalField])
        : Number.NaN
      const receiptTotal = Number.isFinite(savedAmount) ? savedAmount : cartTotal
      toast.show({ message: `Sale recorded: ${formatCurrency(receiptTotal, currency)}` })
      checkoutAttempt.current = null
      clearCart()
      resetPayment()
    } catch (error) {
      if (error instanceof UndakitApiError && error.status === 409) checkoutAttempt.current = null
      const message = saleFailureMessage(error)
      setSaleError(message)
      toast.show({ message: message })
    }
  }

  const handlePayment = async (method: string) => {
    if (items.length === 0) return
    setSaleError('')
    if (isMobilePayment(method) && hasOnlineMobilePayment) {
      setSelectedMethod(method)
      setPhoneError('')
      return
    }
    setProcessing(true)
    try { await completeSale(method) } finally { setProcessing(false) }
  }

  const initiateMobilePayment = async () => {
    if (!selectedMethod || !isKenyanPhone(phoneNumber)) {
      setPhoneError('Enter a valid Kenyan phone number, for example 0712 345 678.')
      return
    }
    const action = config.actions?.find((item) => item.type === 'initiate_external_operation')
    if (!action) {
      setPhoneError('Mobile-money initiation is not configured for this POS.')
      return
    }
    setProcessing(true)
    try {
      const result = await onAction(action.id, {
        ...transactionContext(selectedMethod),
        client_reference: `pos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      })
      const operation = result?.data || result
      setOperationId(operation?.name || '')
      setPaymentStatus(operation?.status || 'Pending')
    } catch (error) {
      const message = saleFailureMessage(error)
      setSaleError(message)
      toast.show({ message: message })
    } finally { setProcessing(false) }
  }

  const validateMobilePayment = async () => {
    if (!operationId) return
    const action = config.actions?.find((item) => item.type === 'validate_external_operation')
    if (!action) return
    setProcessing(true)
    try {
      const result = await onAction(action.id, { operation_id: operationId })
      const operation = result?.data || result
      const status = operation?.status || 'Pending'
      setPaymentStatus(status)
      if (status === 'Succeeded') await completeSale(selectedMethod || 'mobile_money', operationId)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Payment status could not be checked.'
      setSaleError(message)
      toast.show({ message: message })
    } finally { setProcessing(false) }
  }

  const resetPayment = () => {
    setSelectedMethod(null)
    setPhoneNumber('')
    setOperationId('')
    setPaymentStatus('')
    setPhoneError('')
  }

  const createPrerequisites = async () => {
    if (processing || creatingPrerequisites || setupPending) return
    setCreatingPrerequisites(true)
    try {
      const next = { ...prerequisiteRecords }
      for (const action of prerequisiteActions) {
        const cfg = action.config || {}
        const contextField = String(cfg.context_field || '')
        if (!contextField || next[contextField] || valueForRecord(contextField)) continue
        const inputValues: Record<string, unknown> = {}
        const inputs = Array.isArray(cfg.inputs) ? cfg.inputs as Array<Record<string, unknown>> : []
        for (const input of inputs) {
          const field = String(input.field || input.name || '')
          if (!field) continue
          const raw = prerequisiteInputs[field] ?? String(input.default ?? '')
          const type = String(input.fieldtype || input.type || '').toLowerCase()
          inputValues[field] = ['int', 'integer', 'float', 'currency', 'number'].includes(type) && raw !== '' ? Number(raw) : raw
        }
        const result = await onAction(action.id, {
          ...inputValues,
          _bindings: Object.fromEntries(Object.entries(config.bindings || {}).map(([key, value]) => [key, decodeBinding(String(value || ''))])),
          _prerequisites: next,
          _inputs: inputValues,
        })
        const record = result && typeof result === 'object' && 'data' in result ? (result as { data?: any }).data : result
        const name = String(record?.name || record?.reference || '')
        if (!name) throw new Error(`${String(cfg.label || cfg.target_doctype || 'A required record')} was created without a record name.`)
        next[contextField] = name
        setPrerequisiteRecords({ ...next })
        writeSessionValue(workflowSessionKey(), JSON.stringify(next))
      }
      setPrerequisiteRecords(next)
      toast.show({ message: 'Configured setup records are ready.' })
    } catch (error) {
      setSaleError(error instanceof Error ? error.message : 'Required setup could not be completed.')
      toast.show({ message: error instanceof Error ? error.message : 'Required setup could not be completed.' })
    } finally { setCreatingPrerequisites(false) }
  }

  return (
    <div className="space-y-3 rounded-lg border p-4">
      {prerequisiteFields.length > 0 && <div className="rounded-md border bg-muted/20 px-3 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold">{setupStatus}</p>
            <div className="mt-1 space-y-1">{prerequisiteFields.map((field) => <p className="truncate text-xs text-muted-foreground" key={field}>{prerequisiteLabel(field, prerequisiteActions)}: {valueForRecord(field) || 'Not configured'}</p>)}</div>
          </div>
          {!prerequisitesReady && !setupPending && <Button type="button" size="sm" disabled={processing || creatingPrerequisites} onClick={createPrerequisites}>{creatingPrerequisites ? 'Creating…' : prerequisiteActions[0]?.config?.button_label || 'Complete setup'}</Button>}
        </div>
        {prerequisiteActions.map((action) => {
          if (setupPending || valueForRecord(String(action.config?.context_field || ''))) return null
          const inputs = Array.isArray(action.config?.inputs) ? action.config.inputs as Array<Record<string, unknown>> : []
          return inputs.map((input) => {
            const field = String(input.field || input.name || '')
            if (!field) return null
            const type = String(input.fieldtype || input.type || '').toLowerCase()
            return <label className="mt-2 block text-xs text-muted-foreground" key={`${action.id}:${field}`}>{String(input.label || field)}{type === 'currency' && currency ? ` (${currency})` : ''}{input.required ? ' *' : ''}<input type={['int', 'integer', 'float', 'currency', 'number'].some((part) => type.includes(part)) ? 'number' : 'text'} min={input.min == null ? undefined : Number(input.min)} step={input.step == null ? undefined : Number(input.step)} value={prerequisiteInputs[field] ?? String(input.default ?? '')} onChange={(event) => setPrerequisiteInputs((current) => ({ ...current, [field]: event.target.value }))} className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm" /></label>
          })
        })}
      </div>}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Payment</h3>
        <span className="text-lg font-bold">{formatCurrency(cartTotal, currency)}</span>
      </div>
      {prerequisiteFields.length > 0 && !prerequisitesReady && <div className="rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">Complete workflow setup to take payment</div>}
      <div className={`grid grid-cols-3 gap-2 ${prerequisiteFields.length > 0 && !prerequisitesReady ? 'opacity-45' : ''}`}>
        {[...methods.map((method) => ({ method, comingSoon: false })), ...comingSoonMethods.map((method) => ({ method, comingSoon: true }))].map(({ method, comingSoon }) => (
          <Button key={method} variant="outline" className="flex h-auto flex-col items-center gap-1 py-3" disabled={comingSoon || items.length === 0 || processing || !prerequisitesReady} aria-label={comingSoon ? `${method.replace('_', ' ')} payment, coming soon` : undefined} onClick={() => handlePayment(method)}>
            {processing ? <Loader2 className="h-5 w-5 animate-spin" /> : PAYMENT_ICONS[method] || <Banknote className="h-5 w-5" />}
            <span className="text-xs capitalize">{method.replace('_', ' ')}</span>
            {comingSoon && <span className="rounded-full border px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground">Coming soon</span>}
          </Button>
        ))}
      </div>
      {saleError && <p className="text-xs text-destructive" role="alert">{saleError}</p>}
      {selectedMethod && isMobilePayment(selectedMethod) && hasOnlineMobilePayment && (
        <div className="space-y-2 rounded-md bg-muted/40 p-3">
          <label htmlFor="pos-payment-phone" className="text-sm font-medium">M-Pesa phone number</label>
          <input id="pos-payment-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" value={phoneNumber} disabled={Boolean(operationId) || processing} onChange={(event) => { setPhoneNumber(event.target.value); setPhoneError('') }} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring" />
          <p className="text-xs text-muted-foreground">Send the prompt, then validate the provider response.</p>
          {phoneError && <p className="text-xs text-destructive">{phoneError}</p>}
          {!operationId ? (
            <Button className="w-full" disabled={processing || !phoneNumber.trim()} onClick={initiateMobilePayment}>Send payment prompt</Button>
          ) : (
            <div className="space-y-2">
              <p className="text-sm">Payment status: <span className="font-medium">{paymentStatus || 'Pending'}</span></p>
              <div className="flex gap-2">
                <Button className="flex-1" disabled={processing} onClick={validateMobilePayment}>{processing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Validate payment</Button>
                <Button variant="outline" disabled={processing} onClick={resetPayment}>Cancel</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function isMobilePayment(method: string) {
  return ['mpesa', 'mobile_money', 'mobile'].includes(method.toLowerCase().replace(/\s+/g, '_'))
}

function isKenyanPhone(phone: string) {
  return /^(?:\+254|254|0)(?:1|7)\d{8}$/.test(phone.replace(/[\s-]/g, ''))
}

function normalizePaymentMethod(method: string) {
  switch (method) {
    case 'cash': return 'Cash'
    case 'card': return 'Card'
    case 'mobile_money':
    case 'mobile': return 'Mobile Money'
    case 'mpesa': return 'Mpesa'
    default: return method.split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')
  }
}

function decodeBinding(value: string | undefined): string {
  return value?.startsWith('literal:') ? value.slice('literal:'.length) : value || ''
}

function prerequisiteLabel(field: string, actions: NonNullable<ViewComponentProps['config']['actions']>) {
  const action = actions.find((candidate) => String(candidate.config?.context_field || '') === field)
  return String(action?.config?.label || action?.config?.target_doctype || field.replaceAll('_', ' '))
}

function workflowSessionKey() {
  const site = typeof window === 'undefined' ? 'default' : window.location.pathname.match(/^\/s\/([^/]+)/)?.[1] || 'default'
  return `undakit-workflow-prerequisites:${site}`
}
