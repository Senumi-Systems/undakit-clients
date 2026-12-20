import { describe, expect, it } from 'vitest'
import { UndakitApiError } from '@/lib/api/client'
import { saleFailureMessage, validatePOSCart } from './payment-feedback'

describe('saleFailureMessage', () => {
  it('turns an idempotency conflict into a cashier-readable recovery message', () => {
    expect(saleFailureMessage(new UndakitApiError(
      'idempotency key already used with a different payload',
      'kernel.IDEMPOTENCY_KEY_REUSED',
      409,
    ))).toContain('Your basket is still here')
  })

  it('explains transaction validation failures in terms of the basket and stock', () => {
    expect(saleFailureMessage(new UndakitApiError(
      'invalid or insufficient quantity',
      'kernel.VALIDATION_FAILED',
      400,
    ))).toContain('available stock changed')
  })

  it('recognizes lower-case Engine error codes', () => {
    expect(saleFailureMessage(new UndakitApiError(
      'invalid or insufficient quantity',
      'kernel.validation_failed',
      400,
    ))).toContain('available stock changed')
  })

  it('returns field constraint messages when the Engine supplies them', () => {
    expect(saleFailureMessage(new UndakitApiError(
      'Please fix the highlighted fields and try again.',
      'validation.failed',
      400,
      undefined,
      { fields: [{ message: 'Item 1: Quantity must be at least 1.' }] },
    ))).toBe('Item 1: Quantity must be at least 1.')
  })

  it('keeps a server-provided stock constraint message visible', () => {
    expect(saleFailureMessage(new UndakitApiError(
      'invalid or insufficient quantity',
      'kernel.VALIDATION_FAILED',
      400,
      undefined,
      { fields: [{ message: 'Cup: only 10 in stock.' }] },
    ))).toBe('Cup: only 10 in stock.')
  })
})

describe('validatePOSCart', () => {
  it('reports known stock shortages before sending checkout', () => {
    expect(validatePOSCart([{ product_name: 'Cup', quantity: 21, rate: 100, row: { stock_qty: 10 } }]))
      .toBe('Cup: only 10 in stock. Reduce the quantity and try again.')
  })

  it('rejects fractional or non-positive quantities', () => {
    expect(validatePOSCart([{ product_name: 'Plate', quantity: 1.5 }]))
      .toBe('Plate: quantity must be a whole number greater than zero.')
    expect(validatePOSCart([])).toContain('at least one product')
  })

  it('rejects invalid prices and amounts before checkout', () => {
    expect(validatePOSCart([{ product_name: 'Cup', quantity: 1, rate: -1 }]))
      .toBe('Cup: selling price must be a valid amount of zero or more.')
    expect(validatePOSCart([{ product_name: 'Cup', quantity: 1, rate: Number.NaN }]))
      .toBe('Cup: selling price must be a valid amount of zero or more.')
    expect(validatePOSCart([{ product_name: 'Cup', quantity: Number.MAX_VALUE, rate: 2 }]))
      .toBe('Cup: line amount is too large to process.')
  })
})
