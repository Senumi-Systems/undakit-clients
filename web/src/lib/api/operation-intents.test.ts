import { describe, expect, it } from 'vitest'
import {
  acquirePublishedOperationIntent,
  clearPublishedOperationIntent,
  readPendingPublishedOperationIntent,
} from './operation-intents'

function memoryStorage(): Storage {
  const values = new Map<string, string>()
  return {
    get length() { return values.size },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key) },
    setItem: (key, value) => { values.set(key, String(value)) },
  }
}

describe('published operation intent recovery', () => {
  it('reuses one key for the same scoped operation and canonical input after reload', async () => {
    const storage = memoryStorage()
    const first = await acquirePublishedOperationIntent(storage, 'origin|tenant|alice|entity-a|sales.orders', 'sales.orders~orders~create', {
      amount: 3,
      currency: 'USD',
    }, () => 'intent-stable-1')
    const afterReload = await acquirePublishedOperationIntent(storage, 'origin|tenant|alice|entity-a|sales.orders', 'sales.orders~orders~create', {
      currency: 'USD',
      amount: 3,
    }, () => 'must-not-be-used')

    expect(first.recovered).toBe(false)
    expect(afterReload.recovered).toBe(true)
    expect(afterReload.intent.idempotencyKey).toBe(first.intent.idempotencyKey)
    expect(readPendingPublishedOperationIntent(storage, 'origin|tenant|alice|entity-a|sales.orders')).toEqual(first.intent)
  })

  it('blocks a different payload or operation while an earlier result is unresolved', async () => {
    const storage = memoryStorage()
    await acquirePublishedOperationIntent(storage, 'origin|tenant|alice|sales.orders', 'sales.orders~orders~create', { amount: 3 }, () => 'intent-1')

    await expect(acquirePublishedOperationIntent(storage, 'origin|tenant|alice|sales.orders', 'sales.orders~orders~create', { amount: 4 }))
      .rejects.toThrow('Resolve the saved action')
    await expect(acquirePublishedOperationIntent(storage, 'origin|tenant|alice|sales.orders', 'sales.orders~orders~cancel', { amount: 3 }))
      .rejects.toThrow('Resolve the saved action')
  })

  it('separates actors and entities and allows a new key after a terminal receipt', async () => {
    const storage = memoryStorage()
    const first = await acquirePublishedOperationIntent(storage, 'origin|tenant|alice|entity-a|sales.orders', 'sales.orders~orders~create', { amount: 3 }, () => 'intent-1')
    const otherActor = await acquirePublishedOperationIntent(storage, 'origin|tenant|bob|entity-a|sales.orders', 'sales.orders~orders~create', { amount: 3 }, () => 'intent-2')
    const otherEntity = await acquirePublishedOperationIntent(storage, 'origin|tenant|alice|entity-b|sales.orders', 'sales.orders~orders~create', { amount: 3 }, () => 'intent-3')

    expect(otherActor.intent.idempotencyKey).not.toBe(first.intent.idempotencyKey)
    expect(otherEntity.intent.idempotencyKey).not.toBe(first.intent.idempotencyKey)
    clearPublishedOperationIntent(storage, 'origin|tenant|alice|entity-a|sales.orders', first.intent.idempotencyKey)
    const nextIntent = await acquirePublishedOperationIntent(storage, 'origin|tenant|alice|entity-a|sales.orders', 'sales.orders~orders~create', { amount: 3 }, () => 'intent-4')
    expect(nextIntent.recovered).toBe(false)
    expect(nextIntent.intent.idempotencyKey).toBe('intent-4')
  })
})
