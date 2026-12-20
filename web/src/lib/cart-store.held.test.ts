import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cartScopeKey, HELD_LIMIT, resetCartMemory, useCartStore } from './cart-store'
import type { BusinessScope } from '@/generated/engine-v2'

const tenant: BusinessScope = { tenant_id: 'tenant-a', kind: 'tenant' }
const key = cartScopeKey('/s/acme', 'actor-a', tenant)
const other = cartScopeKey('/s/acme', 'actor-b', tenant)
const coffee = { product: 'coffee', rate: '120.10', quantity: 1, amount: 120.1 }
const tea = { product: 'tea', rate: 3, quantity: 1, amount: 3 }
const heldKey = (scope: string) => `undakit-held-v1:${encodeURIComponent(scope)}`

function memoryStorage() {
  const data = new Map<string, string>()
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v) }, removeItem: (k: string) => { data.delete(k) } }
}
let storage = memoryStorage()
beforeEach(() => { storage = memoryStorage(); vi.stubGlobal('localStorage', storage) })
afterEach(() => { resetCartMemory(); vi.unstubAllGlobals() })

const store = () => useCartStore.getState()
const cart = () => store().readCart(key)

describe('held carts', () => {
  it('holds the active cart, clears it and keeps exact lines, a note slot and a timestamp', () => {
    store().addItem(key, coffee)
    store().addItem(key, tea)
    expect(store().holdCart(key, 'Joseph K.')).toBe('held')
    expect(cart()).toEqual([])
    const [held] = store().readHeld(key)
    expect(held.items.map((line) => line.product)).toEqual(['coffee', 'tea'])
    expect(held.items[0].rate).toBe('120.10')
    expect(held.createdAt).toBeGreaterThan(0)
  })

  it('refuses to hold an empty cart', () => {
    expect(store().holdCart(key, 'Joseph K.')).toBe('empty')
    expect(store().readHeld(key)).toEqual([])
  })

  it('recalls into an empty cart and removes the held entry', () => {
    store().addItem(key, coffee)
    store().holdCart(key, 'Joseph K.')
    const id = store().readHeld(key)[0].id
    expect(store().recallHeld(key, id, 'Joseph K.')).toBe(true)
    expect(cart().map((line) => line.product)).toEqual(['coffee'])
    expect(store().readHeld(key)).toEqual([])
  })

  it('swap holds the non-empty active sale as "Swapped at" and restores the chosen one', () => {
    store().addItem(key, coffee)
    store().holdCart(key, 'Joseph K.')
    store().addItem(key, tea)
    store().recallHeld(key, store().readHeld(key)[0].id, 'Joseph K.')
    expect(cart().map((line) => line.product)).toEqual(['coffee'])
    const [swapped] = store().readHeld(key)
    expect(swapped.items.map((line) => line.product)).toEqual(['tea'])
    expect(swapped.name).toMatch(/^Swapped at \d\d:\d\d [AP]M$/)
    expect(swapped.heldBy).toBe('Joseph K.')
  })

  it('names a new hold by its time and stamps the cashier', () => {
    store().addItem(key, coffee)
    store().holdCart(key, 'Joseph K.')
    const [held] = store().readHeld(key)
    expect(held.name).toMatch(/^\d\d:\d\d [AP]M$/)
    expect(held.heldBy).toBe('Joseph K.')
  })

  it('keeps a legacy note as the name', () => {
    storage.data.set(heldKey(key), JSON.stringify([{ id: 'old', createdAt: 5, note: 'Table 4', items: [{ product: 'x', rate: 1, quantity: 1 }] }]))
    expect(store().readHeld(key)[0]).toMatchObject({ name: 'Table 4', heldBy: '' })
  })

  it('deletes and renames a held cart, ignoring unknown ids', () => {
    store().addItem(key, coffee)
    store().holdCart(key, 'Joseph K.')
    const id = store().readHeld(key)[0].id
    store().renameHeld(key, id, '  Table 4  ')
    expect(store().readHeld(key)[0].name).toBe('Table 4')
    expect(store().recallHeld(key, 'missing', 'Joseph K.')).toBe(false)
    store().deleteHeld(key, 'missing')
    expect(store().readHeld(key)).toHaveLength(1)
    store().deleteHeld(key, id)
    expect(store().readHeld(key)).toEqual([])
    expect(storage.data.has(heldKey(key))).toBe(false)
  })

  it('stops at the cap with a full result and keeps the active cart', () => {
    for (let i = 0; i < HELD_LIMIT; i += 1) {
      store().addItem(key, coffee)
      expect(store().holdCart(key, 'Joseph K.')).toBe('held')
    }
    store().addItem(key, tea)
    expect(store().holdCart(key, 'Joseph K.')).toBe('full')
    expect(cart().map((line) => line.product)).toEqual(['tea'])
    expect(store().readHeld(key)).toHaveLength(HELD_LIMIT)
    store().recallHeld(key, store().readHeld(key)[0].id, 'Joseph K.')
    expect(store().readHeld(key)).toHaveLength(HELD_LIMIT)
  })

  it('survives a reload and stays scoped by key', () => {
    store().addItem(key, coffee)
    store().holdCart(key, 'Joseph K.')
    resetCartMemory()
    expect(store().readHeld(key)).toHaveLength(1)
    expect(store().readHeld(other)).toEqual([])
  })

  it('persists only the id, time, name, cashier and cart lines (no payment state)', () => {
    store().addItem(key, coffee)
    store().holdCart(key, 'Joseph K.')
    store().renameHeld(key, store().readHeld(key)[0].id, 'Table 4')
    const [stored] = JSON.parse(storage.data.get(heldKey(key)) ?? '[]') as Array<Record<string, unknown>>
    expect(Object.keys(stored).sort()).toEqual(['createdAt', 'heldBy', 'id', 'items', 'name'])
  })

  it('keeps valid held carts and drops corrupt entries or corrupt storage', () => {
    const good = { id: 'a', createdAt: 5, items: [{ product: 'x', rate: 1, quantity: 1 }] }
    storage.data.set(heldKey(key), JSON.stringify([good, { id: 'b', createdAt: 'now', items: [] }, { id: 'c', createdAt: 1, items: [{ product: 'y', rate: 'free', quantity: 1 }] }]))
    expect(store().readHeld(key).map((h) => h.id)).toEqual(['a'])
    for (const raw of ['{oops', '{"a":1}']) {
      resetCartMemory()
      storage.data.set(heldKey(key), raw)
      expect(store().readHeld(key)).toEqual([])
    }
  })

  it('keeps working in memory when storage throws', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('quota') }, removeItem: () => { throw new Error('blocked') } })
    store().addItem(key, coffee)
    expect(store().holdCart(key, 'Joseph K.')).toBe('held')
    expect(store().readHeld(key)).toHaveLength(1)
  })
})
