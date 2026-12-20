import { useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import type { ApplicationCatalog, ApplicationCatalogOperation, OperationReceipt } from '@/generated/engine-v2'
import { api, UndakitApiError } from '@/lib/api/client'
import { acquirePublishedOperationIntent, clearPublishedOperationIntent, readPendingPublishedOperationIntent } from '@/lib/api/operation-intents'
import { paymentLinesOf, resolvePaymentIntents } from '@/lib/api/payments'
import { requiredFieldError } from '@/components/forms/form-runtime'
import { formToInput, hasInputErrors, schemaToFields, validateInput, type InputErrors } from '@/lib/published-form'
import { FieldRenderer } from '@/components/forms/FieldRenderer'
import { Button } from '@/components/ui/button'
import { ReceiptSummary } from './ReceiptSummary'

type Receipt = OperationReceipt
const NO_ERRORS: InputErrors = { fields: {}, rows: {} }

function operationStorage(): Storage {
  try {
    return window.localStorage
  } catch {
    throw new Error('Browser storage is unavailable, so this action cannot be retried safely.')
  }
}

export function inputSchemaFor(catalog: ApplicationCatalog, operation: ApplicationCatalogOperation): unknown {
  return catalog.schemas.find((item) => item.ref.id === operation.input_schema.id && item.ref.version === operation.input_schema.version)?.schema
}

export function PublishedOperationForm({ catalog, operation, intentIdentity, currency, moduleLabel, onViewRecord, onCompleted }: {
  catalog: ApplicationCatalog
  operation: ApplicationCatalogOperation
  intentIdentity: string
  currency: string
  moduleLabel: string
  onViewRecord?: (reference: string) => void
  onCompleted?: (receipt: Receipt) => void
}) {
  const fields = useMemo(() => schemaToFields(inputSchemaFor(catalog, operation)), [catalog, operation])
  const [data, setData] = useState<Record<string, unknown>>({})
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [errors, setErrors] = useState<InputErrors>(NO_ERRORS)
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [pendingKey, setPendingKey] = useState<string | null>(() => {
    try { return readPendingPublishedOperationIntent(operationStorage(), intentIdentity)?.idempotencyKey ?? null } catch { return null }
  })
  const title = operation.presentation.title || operation.operation
  const [paymentSession, setPaymentSession] = useState(() => {
    const key = `undakit.payment-session:v1:${intentIdentity}`
    try { return window.localStorage.getItem(key) ?? (() => { const id = crypto.randomUUID(); window.localStorage.setItem(key, id); return id })() } catch { return crypto.randomUUID() }
  })
  const newPaymentSession = () => {
    const id = crypto.randomUUID()
    try { window.localStorage.setItem(`undakit.payment-session:v1:${intentIdentity}`, id) } catch { /* in-memory only */ }
    setPaymentSession(id)
  }

  useEffect(() => {
    setData({})
    setErrors(NO_ERRORS)
    setTouched({})
    setReceipt(null)
    setMessage(null)
  }, [operation.operation_ref])

  const settled = (result: Receipt, key: string) => {
    setReceipt(result)
    setMessage(null)
    const unresolved = result.status === 'accepted' || result.status === 'running' || result.status === 'outcome_unknown'
    if (!unresolved) {
      clearPublishedOperationIntent(operationStorage(), intentIdentity, key)
      setPendingKey(null)
      if (result.status === 'completed') { newPaymentSession(); onCompleted?.(result) }
    }
  }

  async function submit(retryWithoutReceipt = false) {
    const nextErrors = validateInput(fields, data)
    setErrors(nextErrors)
    if (hasInputErrors(nextErrors) || busy) return
    setBusy(true)
    let dispatched = false
    try {
      const input = formToInput(fields, data)
      const payment = operation.payment
      const paymentLines = paymentLinesOf(input, payment)
      if (payment && paymentLines.length > 0) {
        const resolved = await resolvePaymentIntents({ lines: paymentLines, sessionId: paymentSession, currency, operationRef: operation.operation_ref, payment })
        if (resolved.failed.length > 0) { setMessage(`Payment failed (${resolved.failed.join(', ')}). Fix the payment line and submit again.`); return }
        if (resolved.pending.length > 0) { setMessage(`Waiting for ${resolved.pending.join(', ')} payment confirmation. Submit again once it is confirmed.`); return }
        input[payment.lines_field] = resolved.lines
      }
      const { intent, recovered } = await acquirePublishedOperationIntent(operationStorage(), intentIdentity, operation.operation_ref, input)
      setPendingKey(intent.idempotencyKey)
      const scoped = api.forBusinessScope(catalog.business_scope)
      if (recovered) {
        try {
          settled(await scoped.lookupPublishedOperation(operation, intent.idempotencyKey), intent.idempotencyKey)
          return
        } catch (error) {
          if (!(error instanceof UndakitApiError && error.code === 'module.operation_receipt_not_found') || !retryWithoutReceipt) {
            setMessage('The previous attempt has no recorded result yet. Submit again with the same details to retry it safely.')
            return
          }
        }
      }
      dispatched = true
      settled(await scoped.executePublishedOperation(operation, input, intent.idempotencyKey), intent.idempotencyKey)
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'The action could not be completed.'
      setMessage(dispatched
        ? `${detail} The result is not confirmed yet. Use "Check result" before trying again.`
        : detail)
    } finally {
      setBusy(false)
    }
  }

  async function checkResult() {
    if (busy) return
    setBusy(true)
    try {
      const pending = readPendingPublishedOperationIntent(operationStorage(), intentIdentity)
      if (!pending) { setPendingKey(null); return }
      const pendingOperation = catalog.published_operations.find((entry) => entry.operation_ref === pending.operationRef)
      if (!pendingOperation) throw new Error('The saved action is no longer available to you.')
      settled(await api.forBusinessScope(catalog.business_scope).lookupPublishedOperation(pendingOperation, pending.idempotencyKey), pending.idempotencyKey)
    } catch (error) {
      setMessage(error instanceof UndakitApiError && error.code === 'module.operation_receipt_not_found'
        ? 'No result is recorded for the previous attempt. Submit again with the same details to retry it safely.'
        : error instanceof Error ? error.message : 'The previous result is unavailable.')
    } finally {
      setBusy(false)
    }
  }

  const startAnother = () => {
    setData({})
    setErrors(NO_ERRORS)
    setTouched({})
    setReceipt(null)
  }

  if (receipt && receipt.status === 'completed') {
    return <ReceiptSummary receipt={receipt} title={title} currency={currency} totalOutput={operation.presentation.line_entry?.total_output} printable onViewRecord={onViewRecord} onStartAnother={startAnother} />
  }

  const simpleFields = fields.filter((field) => field.fieldtype !== 'Table')
  const tableFields = fields.filter((field) => field.fieldtype === 'Table')
  const onChange = (fieldname: string, value: unknown) => {
    setData((current) => ({ ...current, [fieldname]: value }))
    if (errors.fields[fieldname]) setErrors((current) => ({ ...current, fields: { ...current.fields, [fieldname]: '' } }))
  }

  return (
    <form
      className="space-y-6"
      noValidate
      onSubmit={(event) => { event.preventDefault(); void submit(Boolean(pendingKey)) }}
      aria-label={title}
    >
      {pendingKey && !receipt && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm" role="alert">
          <span>A previous “{title}” attempt has not confirmed its result.</span>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void checkResult()}>Check result</Button>
        </div>
      )}
      {fields.length === 0 ? (
        <p className="text-sm text-muted-foreground">This action takes no input.</p>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {simpleFields.map((field) => (
              <div key={field.fieldname} className={field.fieldtype === 'Text' || field.fieldtype === 'JSON' ? 'md:col-span-2' : undefined} onBlur={() => setTouched((current) => (current[field.fieldname] ? current : { ...current, [field.fieldname]: true }))}>
                <FieldRenderer field={field} value={data[field.fieldname]} onChange={onChange} disabled={busy} error={errors.fields[field.fieldname] || (touched[field.fieldname] ? requiredFieldError(field, data[field.fieldname], data) ?? undefined : undefined)} formData={data} />
              </div>
            ))}
          </div>
          {tableFields.map((field) => (
            <section key={field.fieldname} aria-label={field.label}>
              <FieldRenderer field={field} value={data[field.fieldname] ?? []} onChange={onChange} disabled={busy} error={errors.fields[field.fieldname] || undefined} formData={data} childErrors={errors.rows[field.fieldname]} lineEntry={operation.presentation.line_entry} />
            </section>
          ))}
        </>
      )}
      {receipt && <ReceiptSummary receipt={receipt} title={title} currency={currency} totalOutput={operation.presentation.line_entry?.total_output} />}
      {message && <p className="text-sm text-destructive" role="alert">{message}</p>}
      <div className="flex flex-wrap items-center gap-3 border-t pt-4">
        <Button type="submit" disabled={busy}>
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {pendingKey ? `Retry ${title.toLowerCase()}` : title}
        </Button>
        <p className="text-xs text-muted-foreground">Recorded by {moduleLabel}. Retrying never records it twice.</p>
      </div>
    </form>
  )
}
