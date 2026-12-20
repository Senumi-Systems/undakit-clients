// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readRecentSales, recordRecentSales, RECENT_LIMIT } from './till-recent'

// Each case uses its own scope so the session copy never leaks between cases.
let scope = 0
const fresh = () => `scope-${scope++}`

afterEach(() => { vi.restoreAllMocks() })

describe('recent sales', () => {
  it.each([
    { name: 'nothing sold yet is empty', keys: [] as string[], expected: [] as string[] },
    { name: 'a sale lists its products', keys: ['A', 'B'], expected: ['A', 'B'] },
    { name: 'a repeat moves to the front once', keys: ['A', 'B', 'A'], expected: ['A', 'B'] },
    { name: 'empty keys are ignored', keys: ['', 'A'], expected: ['A'] },
    { name: 'the list keeps the newest six distinct products', keys: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], expected: ['A', 'B', 'C', 'D', 'E', 'F'] },
  ])('$name', ({ keys, expected }) => {
    const scopeKey = fresh()
    recordRecentSales(scopeKey, keys)
    expect(readRecentSales(scopeKey).map((sale) => sale.key)).toEqual(expected)
  })

  it('keeps the sale time of each product', () => {
    const scopeKey = fresh()
    recordRecentSales(scopeKey, ['A'], 1_000)
    recordRecentSales(scopeKey, ['B'], 2_000)
    expect(readRecentSales(scopeKey)).toEqual([{ key: 'B', at: 2_000 }, { key: 'A', at: 1_000 }])
    expect(RECENT_LIMIT).toBe(6)
  })

  it('an empty scope reads and writes nothing', () => {
    recordRecentSales('', ['A'])
    expect(readRecentSales('')).toEqual([])
  })

  it('falls back to the session copy when storage throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('locked') })
    const scopeKey = fresh()
    recordRecentSales(scopeKey, ['A'])
    expect(readRecentSales(scopeKey).map((sale) => sale.key)).toEqual(['A'])
  })

  it('ignores stored entries that are not sales', () => {
    const scopeKey = fresh()
    localStorage.setItem(`undakit-till-recent-v1:${encodeURIComponent(scopeKey)}`, JSON.stringify([{ key: 'A', at: 1 }, { key: 3 }, null]))
    expect(readRecentSales(scopeKey)).toEqual([{ key: 'A', at: 1 }])
  })
})
