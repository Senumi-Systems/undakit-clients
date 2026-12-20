import type { BusinessScope } from '@/generated/engine-v2'

export interface PendingCheckoutIntent {
  operation_ref: string
  idempotency_key: string
  created_at: string
}

export interface PendingStkPaymentAttempt {
  session_id: string
  account_id: string
  phone: string
  source_id: string
  amount: string
}

export interface PendingPaymentLinkAttempt {
  session_id: string
  account_id: string
  source_id: string
  amount: string
  purpose: string
  intent_id?: string
  payment_url?: string
  expires_at?: string
}

const stkAttemptKey = (identity: string) => `undakit.stk-payment:v1:${identity}`
const paymentLinkAttemptKey = (identity: string) => `undakit.payment-link:v1:${identity}`

/** Keeps the original prompt inputs in this tab so an uncertain request can be safely replayed after reload. */
export function readStkPaymentAttempt(identity: string): PendingStkPaymentAttempt | null {
  try {
    const raw = window.sessionStorage.getItem(stkAttemptKey(identity))
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<PendingStkPaymentAttempt>
    if (![value.session_id, value.account_id, value.phone, value.source_id, value.amount].every((item) => typeof item === 'string' && item.trim())) return null
    return value as PendingStkPaymentAttempt
  } catch {
    return null
  }
}

export function writeStkPaymentAttempt(identity: string, attempt: PendingStkPaymentAttempt): boolean {
  try {
    window.sessionStorage.setItem(stkAttemptKey(identity), JSON.stringify(attempt))
    return true
  } catch {
    return false
  }
}

export function clearStkPaymentAttempt(identity: string): void {
  try { window.sessionStorage.removeItem(stkAttemptKey(identity)) } catch { /* session storage may be disabled */ }
}

/** Keeps the link key and source context in this tab so retries return the same URL and intent. */
export function readPaymentLinkAttempt(identity: string): PendingPaymentLinkAttempt | null {
  try {
    const raw = window.sessionStorage.getItem(paymentLinkAttemptKey(identity))
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<PendingPaymentLinkAttempt>
    if (![value.session_id, value.account_id, value.source_id, value.amount, value.purpose].every((item) => typeof item === 'string' && item.trim())) return null
    return value as PendingPaymentLinkAttempt
  } catch {
    return null
  }
}

export function writePaymentLinkAttempt(identity: string, attempt: PendingPaymentLinkAttempt): boolean {
  try {
    window.sessionStorage.setItem(paymentLinkAttemptKey(identity), JSON.stringify(attempt))
    return true
  } catch {
    return false
  }
}

export function clearPaymentLinkAttempt(identity: string): void {
  try { window.sessionStorage.removeItem(paymentLinkAttemptKey(identity)) } catch { /* session storage may be disabled */ }
}

export function checkoutStorageKey(
  siteRoute: string,
  viewId: string,
  actorId: string,
  scope: BusinessScope,
  operationRef: string,
): string {
  if (![siteRoute, viewId, actorId, scope.tenant_id, operationRef].every((value) => value.trim())) {
    throw new TypeError('Checkout recovery identity is incomplete')
  }
  return [
    'undakit-checkout-v2', siteRoute, viewId, actorId, scope.tenant_id, scope.kind,
    scope.kind === 'legal_entity' ? scope.legal_entity_id : '', operationRef,
  ].map((value) => encodeURIComponent(value)).join(':')
}

export function readPendingCheckout(key: string): PendingCheckoutIntent | null {
  try {
    const raw = window.sessionStorage.getItem(key)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<PendingCheckoutIntent>
    if (typeof value.operation_ref !== 'string' || typeof value.idempotency_key !== 'string' || typeof value.created_at !== 'string') return null
    return value as PendingCheckoutIntent
  } catch {
    return null
  }
}

export function writePendingCheckout(key: string, intent: PendingCheckoutIntent): boolean {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(intent))
    return true
  } catch {
    return false
  }
}

export function clearPendingCheckout(key: string): void {
  try { window.sessionStorage.removeItem(key) } catch { /* session storage may be disabled */ }
}
