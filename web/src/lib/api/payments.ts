import type { PaymentOperationContract } from '@/generated/engine-v2'
import { api } from './client'

export interface PaymentIntent {
  id: string
  provider: string
  state: 'created' | 'submitting' | 'pending' | 'unknown' | 'confirmed' | 'failed' | 'cancelled' | 'expired'
  failure_reason?: string
}

export interface PaymentIntentRequest {
  provider: string
  amount: string
  currency: string
  source_doctype: string
  source_id?: string
  source_revision?: string
  payment_method_id?: string
  purpose?: string
  // Manual provider: the account paid to and the confirmation code the customer gave.
  payment_account?: string
  reference?: string
  // The published operation that declares the payment binding. The Engine
  // authorises the intent through that operation's write grant, which is how a
  // Cashier (no create on the source DocType) may create one.
  operation_ref: string
  contact?: string
}

export interface PaymentLinkRequest {
  provider: string
  amount: string
  currency: string
  source_doctype: string
  source_id: string
  source_revision?: string
  operation_ref?: string
  payment_method_id: string
  purpose?: string
}

export interface PaymentLinkIntent extends PaymentIntent {
  payment_url: string
  expires_at: string
}

export interface PaymentLinkResponse {
  data: PaymentIntent & { payment_url?: string; payment_link_url?: string; payment_link_expires_at?: string; expires_at?: string }
  payment_url?: string
  expires_at?: string
}

export type PaymentIntentRequester = (body: PaymentIntentRequest, idempotencyKey: string) => Promise<PaymentIntent>

export const requestPaymentIntent: PaymentIntentRequester = (body, key) =>
  api.post<PaymentIntent>('/api/v1/payments', body, undefined, { 'Idempotency-Key': key })

export const paymentLinkKey = (sessionId: string): string => `${sessionId}:payment-link`

export async function createPaymentLink(body: PaymentLinkRequest, idempotencyKey: string): Promise<PaymentLinkIntent> {
  const envelope = await api.postEnvelope('/api/v1/payments/links', body, undefined, { 'Idempotency-Key': idempotencyKey })
  const response = envelope as unknown as PaymentLinkResponse
  const data = response.data && typeof response.data === 'object' ? response.data : {} as PaymentLinkResponse['data']
  return {
    ...data,
    payment_url: String(response.payment_url ?? data.payment_url ?? data.payment_link_url ?? ''),
    expires_at: String(response.expires_at ?? data.expires_at ?? data.payment_link_expires_at ?? ''),
  }
}

export const getPaymentIntent = (id: string): Promise<PaymentIntent> =>
  api.get<PaymentIntent>(`/api/v1/payments/${encodeURIComponent(id)}`)

export function paymentProvider(method: unknown): string {
  const slug = String(method ?? '').trim().toLowerCase().replace(/\s+/g, '_')
  return slug === 'mobile_money' ? 'mpesa' : slug
}

const normalizedCode = (value: unknown) => String(value ?? '').replace(/\s+/g, '').toUpperCase()

// A manual intent is keyed by what it records plus a scope that lasts until the sale completes, not by
// the form session. The Engine accepts a confirmation code once per account, so a retry, or a fresh
// attempt after a refused sale, must replay the intent already created for this code and amount instead
// of being refused as a duplicate; the next sale gets a new scope, so a reused code reaches the Engine's
// "already recorded" refusal.
export function manualLineKey(line: Record<string, unknown>, amountField = 'amount', currencyField = 'currency', scope = ''): string {
  return ['manual', scope, line.payment_account, normalizedCode(line.confirmation_code), line[amountField], line[currencyField]].map(String).join(':')
}

export function paymentLineKey(sessionId: string, index: number): string {
  return `${sessionId}:payment:${index}`
}

export interface PaymentResolution {
  lines: Record<string, unknown>[]
  pending: string[]
  unknown: string[]
  failed: string[]
}

// One intent per payment line. The key depends only on the form session and line
// index, so a retry replays the same intent instead of creating another.
export async function resolvePaymentIntents(args: {
  lines: Record<string, unknown>[]
  sessionId: string
  currency: string
  operationRef: string
  payment: PaymentOperationContract
  sourceId?: string
  sourceRevision?: string
  // Lasts until the sale completes; see manualLineKey.
  manualScope?: string
  request?: PaymentIntentRequester
}): Promise<PaymentResolution> {
  const request = args.request ?? requestPaymentIntent
  const out: PaymentResolution = { lines: [], pending: [], unknown: [], failed: [] }
  for (const [index, line] of args.lines.entries()) {
    const { source_doctype, amount_field, currency_field, reference_field } = args.payment
    const { confirmation_code: code, collection_mode: collectionMode, contact, ...saleLine } = line
    if (collectionMode === 'link' && typeof line[reference_field] === 'string' && line[reference_field]) {
      out.lines.push(saleLine)
      continue
    }
    if ((args.payment.settles_at_till ?? []).includes(String(line.method ?? ''))) {
      out.lines.push(saleLine)
      continue
    }
    const account = typeof line.payment_account === 'string' ? line.payment_account : ''
    const isSTK = collectionMode === 'stk'
    const provider = isSTK ? 'daraja' : account ? 'manual' : paymentProvider(line.method)
    const intent = await request({
      provider,
      amount: String(line[amount_field] ?? ''),
      currency: String(line[currency_field] || args.currency),
      source_doctype,
      ...(args.sourceId ? { source_id: args.sourceId } : {}),
      ...(args.sourceRevision ? { source_revision: args.sourceRevision } : {}),
      operation_ref: args.operationRef,
      ...(isSTK ? { payment_method_id: account, contact: String(contact ?? '') } : {}),
      ...(!isSTK && account ? { payment_account: account, reference: normalizedCode(code) } : {}),
    }, !isSTK && account ? manualLineKey(line, amount_field, currency_field, args.manualScope) : paymentLineKey(args.sessionId, index))
    if (intent.state === 'created' || intent.state === 'submitting' || intent.state === 'pending') out.pending.push(provider)
    if (intent.state === 'unknown') out.unknown.push(provider)
    if (intent.state === 'failed' || intent.state === 'cancelled' || intent.state === 'expired') {
      out.failed.push(intent.failure_reason ? `${provider}: ${intent.failure_reason}` : provider)
    }
    out.lines.push({ ...saleLine, [reference_field]: intent.id })
  }
  return out
}

// Without a payment descriptor the operation has no payment guard: request nothing.
export function paymentLinesOf(input: Record<string, unknown>, payment?: PaymentOperationContract): Record<string, unknown>[] {
  const lines = payment ? input[payment.lines_field] : undefined
  return Array.isArray(lines) ? lines as Record<string, unknown>[] : []
}
