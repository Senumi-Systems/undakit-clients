import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cartScopeKey, resetCartMemory, useCartStore } from './cart-store'
import { validatePOSCart } from '@/components/views/payment-feedback'
import { lineStockShort, TILL_STOCK_FIELD } from './till-stock'

const KEY = cartScopeKey('/s/shop', 'cashier', { tenant_id: 't', kind: 'tenant' })

function memoryStorage() {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v) }, removeItem: (k: string) => { data.delete(k) } }
}

beforeEach(() => { vi.stubGlobal('localStorage', memoryStorage()) })
afterEach(() => { resetCartMemory(); vi.unstubAllGlobals() })

const line = (row: Record<string, unknown>) => ({ name: 'LT', product: 'LT', product_name: 'Lenovo T460s', rate: '30000.00', quantity: 1, row })
const cart = () => useCartStore.getState().readCart(KEY)

// A product added while its stock was 0 keeps that row; the till later loads it with stock.
describe('stale product rows on cart lines', () => {
  const cases = [
    {
      name: 'register: stock_qty 0 when added, 10 now',
      stale: { name: 'LT', stock_qty: 0 },
      fresh: { name: 'LT', stock_qty: 10 },
      blocked: () => validatePOSCart(cart()) !== null,
    },
    {
      name: 'till: location stock 0 when added, 10 now',
      stale: { name: 'LT', [TILL_STOCK_FIELD]: 0 },
      fresh: { name: 'LT', [TILL_STOCK_FIELD]: 10 },
      blocked: () => cart().some((item) => lineStockShort(item) !== null),
    },
  ]

  it.each(cases)('$name: refreshRows clears the false shortage and keeps quantity and price', ({ stale, fresh, blocked }) => {
    useCartStore.getState().addItem(KEY, line(stale))
    expect(blocked()).toBe(true)
    useCartStore.getState().refreshRows(KEY, new Map([['LT', fresh]]))
    expect(blocked()).toBe(false)
    expect(cart()).toMatchObject([{ quantity: 1, rate: '30000.00', row: fresh }])
    resetCartMemory()
    expect(cart()).toMatchObject([{ row: fresh }])
  })

  it.each(cases)('$name: tapping the product again takes its current row', ({ stale, fresh, blocked }) => {
    useCartStore.getState().addItem(KEY, line(stale))
    useCartStore.getState().addItem(KEY, line(fresh))
    expect(cart()).toMatchObject([{ quantity: 2, row: fresh }])
    expect(blocked()).toBe(false)
  })

  it('refreshes held sales too', () => {
    const store = useCartStore.getState()
    store.addItem(KEY, line({ name: 'LT', stock_qty: 0 }))
    expect(store.holdCart(KEY, 'Amina')).toBe('held')
    store.refreshRows(KEY, new Map([['LT', { name: 'LT', stock_qty: 10 }]]))
    expect(useCartStore.getState().readHeld(KEY)[0].items).toMatchObject([{ row: { stock_qty: 10 } }])
  })

  it('writes nothing when no row changed, and leaves other lines and the last-added line alone', () => {
    const store = useCartStore.getState()
    store.addItem(KEY, line({ name: 'LT', stock_qty: 10 }))
    store.addItem(KEY, { product: 'NOROW', rate: '5', quantity: 1 })
    const before = useCartStore.getState()
    store.refreshRows(KEY, new Map<string, unknown>([['LT', { name: 'LT', stock_qty: 10 }], ['NOROW', { stock_qty: 3 }], ['GONE', {}]]))
    const after = useCartStore.getState()
    expect(after.carts[KEY]).toBe(before.carts[KEY])
    expect(after.held).toBe(before.held)
    expect(after.lastAdded[KEY]).toBe('NOROW')
    expect(cart()[1]).not.toHaveProperty('row')
  })
})
