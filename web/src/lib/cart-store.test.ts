import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cartScopeKey, resetCartMemory, useCartStore } from './cart-store'
import type { BusinessScope } from '@/generated/engine-v2'

const tenant: BusinessScope = { tenant_id: 'tenant-a', kind: 'tenant' }
const entityA: BusinessScope = { tenant_id: 'tenant-a', kind: 'legal_entity', legal_entity_id: 'entity-a' }
const entityB: BusinessScope = { tenant_id: 'tenant-a', kind: 'legal_entity', legal_entity_id: 'entity-b' }

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v) },
    removeItem: (k: string) => { data.delete(k) },
  }
}

let storage = memoryStorage()
beforeEach(() => { storage = memoryStorage(); vi.stubGlobal('localStorage', storage) })
afterEach(() => { resetCartMemory(); vi.unstubAllGlobals() })

describe('scoped cart', () => {
  it('keeps exact decimal-string rates through increment and reload', () => {
    const key = cartScopeKey('/s/acme', 'actor-a', tenant)
    const store = useCartStore.getState()
    store.addItem(key, { product: 'tea', rate: '120.10', quantity: 1 })
    store.addItem(key, { product: 'tea', rate: '120.10', quantity: 1 })
    expect(useCartStore.getState().carts[key]).toMatchObject([{ rate: '120.10', quantity: 2, amount: 240.2 }])
    resetCartMemory()
    expect(useCartStore.getState().readCart(key)).toMatchObject([{ rate: '120.10', quantity: 2 }])
  })

  it('isolates site, actor and legal entity carts', () => {
    const entityAKey = cartScopeKey('/s/acme', 'actor-a', entityA)
    const otherActorKey = cartScopeKey('/s/acme', 'actor-b', entityA)
    const otherSiteKey = cartScopeKey('/s/other', 'actor-a', entityA)
    const otherEntityKey = cartScopeKey('/s/acme', 'actor-a', entityB)
    const store = useCartStore.getState()

    store.addItem(entityAKey, { product: 'coffee', rate: 4, quantity: 1, amount: 4 })

    expect(useCartStore.getState().carts[entityAKey]).toHaveLength(1)
    expect(useCartStore.getState().carts[otherActorKey] ?? []).toHaveLength(0)
    expect(useCartStore.getState().carts[otherSiteKey] ?? []).toHaveLength(0)
    expect(useCartStore.getState().carts[otherEntityKey] ?? []).toHaveLength(0)
  })

  it('a delayed completion can clear only the cart that started it', () => {
    const oldKey = cartScopeKey('/s/acme', 'actor-a', entityA)
    const currentKey = cartScopeKey('/s/acme', 'actor-a', entityB)
    const store = useCartStore.getState()
    store.addItem(oldKey, { product: 'coffee', rate: 4, quantity: 1, amount: 4 })
    store.addItem(currentKey, { product: 'tea', rate: 3, quantity: 1, amount: 3 })

    store.clearCart(oldKey)

    expect(useCartStore.getState().carts[oldKey]).toEqual([])
    expect(useCartStore.getState().carts[currentKey]?.map((item) => item.product)).toEqual(['tea'])
  })

  it('keeps the tenant cart separate from legal entity carts', () => {
    expect(cartScopeKey('/s/acme', 'actor-a', tenant)).not.toBe(cartScopeKey('/s/acme', 'actor-a', entityA))
  })
})

describe('cart interactions', () => {
  const key = cartScopeKey('/s/acme', 'actor-a', tenant)
  const coffee = { product: 'coffee', product_name: 'Coffee', rate: 0.1, quantity: 1, amount: 0.1 }
  const tea = { product: 'tea', rate: 3, quantity: 1, amount: 3 }
  const lines = () => useCartStore.getState().carts[key]

  it('increments on re-add with an exact line amount', () => {
    const store = useCartStore.getState()
    store.addItem(key, coffee)
    store.addItem(key, coffee)
    store.addItem(key, coffee)
    expect(lines()).toHaveLength(1)
    expect(lines()[0]).toMatchObject({ quantity: 3, amount: 0.3 })
    expect(useCartStore.getState().total(key)).toBe(0.3)
  })

  it('increment, decrement and setQuantity adjust one line; zero removes it', () => {
    const store = useCartStore.getState()
    store.addItem(key, coffee)
    store.addItem(key, tea)
    store.increment(key, 'tea')
    expect(lines()[1]).toMatchObject({ quantity: 2, amount: 6 })
    store.decrement(key, 'tea')
    expect(lines()[1].quantity).toBe(1)
    store.setQuantity(key, 'coffee', 2.5)
    expect(lines()[0]).toMatchObject({ quantity: 2.5, amount: 0.25 })
    store.setQuantity(key, 'coffee', 0)
    expect(lines().map((l) => l.product)).toEqual(['tea'])
    store.decrement(key, 'tea')
    expect(lines()).toEqual([])
  })

  it('removeLine drops one line and voidLast drops the most recently touched line', () => {
    const store = useCartStore.getState()
    store.addItem(key, coffee)
    store.addItem(key, tea)
    store.increment(key, 'coffee')
    expect(useCartStore.getState().lastAdded[key]).toBe('coffee')
    store.voidLast(key)
    expect(lines().map((l) => l.product)).toEqual(['tea'])
    store.removeLine(key, 'tea')
    expect(lines()).toEqual([])
    store.voidLast(key)
    expect(lines()).toEqual([])
  })
})

describe('cart persistence', () => {
  const key = cartScopeKey('/s/acme', 'actor-a', tenant)
  const other = cartScopeKey('/s/acme', 'actor-b', tenant)

  it('restores a cart after a reload, scoped by key', () => {
    useCartStore.getState().addItem(key, { product: 'coffee', rate: 4, quantity: 2, amount: 8 })
    resetCartMemory()
    expect(useCartStore.getState().carts[key]).toBeUndefined()
    useCartStore.getState().increment(key, 'coffee')
    expect(useCartStore.getState().carts[key][0]).toMatchObject({ quantity: 3, amount: 12 })
    resetCartMemory()
    expect(useCartStore.getState().readCart(key)[0].quantity).toBe(3)
    expect(useCartStore.getState().readCart(other)).toEqual([])
  })

  it('clearing the cart removes the stored copy', () => {
    useCartStore.getState().addItem(key, { product: 'coffee', rate: 4, quantity: 1, amount: 4 })
    useCartStore.getState().clearCart(key)
    resetCartMemory()
    expect(useCartStore.getState().readCart(key)).toEqual([])
    expect(storage.data.size).toBe(0)
  })

  it.each([
    ['not json', '{oops'],
    ['not an array', '{"a":1}'],
    ['bad line', JSON.stringify([{ product: 'x', rate: 'free', quantity: 1 }])],
    ['zero quantity', JSON.stringify([{ product: 'x', rate: 1, quantity: 0 }])],
  ])('ignores corrupt storage (%s)', (_name, raw) => {
    storage.data.set(`undakit-cart-v1:${encodeURIComponent(key)}`, raw)
    expect(useCartStore.getState().readCart(key)).toEqual([])
  })

  it('keeps working in memory when storage throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('quota') },
      removeItem: () => { throw new Error('blocked') },
    })
    useCartStore.getState().addItem(key, { product: 'coffee', rate: 4, quantity: 1, amount: 4 })
    useCartStore.getState().increment(key, 'coffee')
    expect(useCartStore.getState().carts[key][0].quantity).toBe(2)
  })
})
