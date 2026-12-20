import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkoutStorageKey, clearPaymentLinkAttempt, clearPendingCheckout, clearStkPaymentAttempt, readPaymentLinkAttempt, readPendingCheckout, readStkPaymentAttempt, writePaymentLinkAttempt, writePendingCheckout, writeStkPaymentAttempt } from './payment-session'

describe('pending checkout recovery storage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('preserves the same operation and idempotency key through a reload', () => {
    const values = new Map<string, string>()
    vi.stubGlobal('window', { sessionStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    } })
    const intent = { operation_ref: 'sales.orders~sales.checkout~submit', idempotency_key: 'intent-1', created_at: '2026-11-03T00:00:00Z' }

    expect(writePendingCheckout('checkout', intent)).toBe(true)
    expect(readPendingCheckout('checkout')).toEqual(intent)
    clearPendingCheckout('checkout')
    expect(readPendingCheckout('checkout')).toBeNull()
  })

  it('does not allow checkout to proceed when browser storage is unavailable', () => {
    vi.stubGlobal('window', { sessionStorage: { setItem: () => { throw new Error('blocked') } } })
    expect(writePendingCheckout('checkout', { operation_ref: 'sales.orders~sales.checkout~submit', idempotency_key: 'intent-1', created_at: 'now' })).toBe(false)
  })

  it('separates checkout recovery by site, stable actor ID, and full business scope', () => {
    const tenant = { tenant_id: 'tenant-a', kind: 'tenant' as const }
    const entityA = { tenant_id: 'tenant-a', kind: 'legal_entity' as const, legal_entity_id: 'entity-a' }
    const base = checkoutStorageKey('https://engine.test|/s/site-a', 'checkout-view', 'user-1', entityA, 'sales.orders~sales.checkout~submit')

    expect(base).not.toBe(checkoutStorageKey('https://engine.test|/s/site-b', 'checkout-view', 'user-1', entityA, 'sales.orders~sales.checkout~submit'))
    expect(base).not.toBe(checkoutStorageKey('https://engine.test|/s/site-a', 'checkout-view', 'user-2', entityA, 'sales.orders~sales.checkout~submit'))
    expect(base).not.toBe(checkoutStorageKey('https://engine.test|/s/site-a', 'checkout-view', 'user-1', { ...entityA, legal_entity_id: 'entity-b' }, 'sales.orders~sales.checkout~submit'))
    expect(base).not.toBe(checkoutStorageKey('https://engine.test|/s/site-a', 'checkout-view', 'user-1', tenant, 'sales.orders~sales.checkout~submit'))
    expect(() => checkoutStorageKey('https://engine.test', 'checkout-view', '', tenant, 'sales.orders~sales.checkout~submit')).toThrow('identity is incomplete')
  })

  it('restores the original STK request details in this tab and clears them when resolved', () => {
    const values = new Map<string, string>()
    vi.stubGlobal('window', { sessionStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    } })
    const attempt = { session_id: 'payment-session-1', account_id: 'PA-1', phone: '254712345678', source_id: 'SALE-1', amount: '120.00' }
    expect(writeStkPaymentAttempt('checkout', attempt)).toBe(true)
    expect(readStkPaymentAttempt('checkout')).toEqual(attempt)
    clearStkPaymentAttempt('checkout')
    expect(readStkPaymentAttempt('checkout')).toBeNull()
  })

  it('keeps the link key and returned URL in this tab for status refresh after reload', () => {
    const values = new Map<string, string>()
    vi.stubGlobal('window', { sessionStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    } })
    const attempt = { session_id: 'payment-session-2', account_id: 'PA-2', source_id: 'SALE-2', amount: '120.00', purpose: 'Sale SALE-2', intent_id: 'pi_2', payment_url: 'https://pay.example/2', expires_at: '2026-12-15T10:00:00Z' }
    expect(writePaymentLinkAttempt('checkout', attempt)).toBe(true)
    expect(readPaymentLinkAttempt('checkout')).toEqual(attempt)
    clearPaymentLinkAttempt('checkout')
    expect(readPaymentLinkAttempt('checkout')).toBeNull()
  })
})
