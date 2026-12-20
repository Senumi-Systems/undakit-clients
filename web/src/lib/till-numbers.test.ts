import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BLOCK_SIZE, LOW_WATER, blockFrom, needsBlock, refillBlock, remaining, takeNumber, useSaleNumberStore, type NumberBlock } from './till-numbers'

const scope = 'scope-a'
const first = 'SALE-2026-00001'

function memoryStorage() {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v) }, removeItem: (k: string) => { data.delete(k) } }
}
beforeEach(() => { vi.stubGlobal('localStorage', memoryStorage()) })
afterEach(() => { useSaleNumberStore.setState({ slots: {} }); vi.unstubAllGlobals() })

describe('sale number blocks', () => {
  it('reads the prefix, width and counter of the first sale name and spans the reserved size', () => {
    expect(blockFrom('till-1', first)).toEqual({ till: 'till-1', prefix: 'SALE-2026-', width: 5, next: 1, last: BLOCK_SIZE })
    expect(blockFrom('till-1', 'no-digits')).toBeNull()
  })

  it('takes numbers in order, zero-padded, and skips a spent block for the next one of the same till', () => {
    let blocks: NumberBlock[] = [{ till: 'till-1', prefix: 'SALE-2026-', width: 5, next: 49, last: 50 }, blockFrom('till-1', 'SALE-2026-00051')!]
    const a = takeNumber(blocks, 'till-1')!
    expect(a.sale).toBe('SALE-2026-00049')
    blocks = a.blocks
    expect(takeNumber(blocks, 'till-1')!.sale).toBe('SALE-2026-00050')
    expect(takeNumber(blocks, 'till-1')!.sale).toBe('SALE-2026-00050')
    expect(takeNumber(blocks, 'till-2')).toBeNull()
  })

  it('reports low when a till has no block or no more than the low-water count', () => {
    const block = blockFrom('till-1', first)!
    expect(needsBlock([], 'till-1')).toBe(true)
    expect(needsBlock([block], 'till-1')).toBe(false)
    expect(needsBlock([{ ...block, next: BLOCK_SIZE - LOW_WATER + 1 }], 'till-1')).toBe(true)
    expect(remaining({ ...block, next: BLOCK_SIZE - LOW_WATER })).toBe(LOW_WATER + 1)
  })

  it('reserves a block only when low, and adds the block it is given', async () => {
    const reserve = vi.fn(async () => first)
    await refillBlock(scope, 'till-1', reserve)
    expect(reserve).toHaveBeenCalledWith('till-1')
    expect(useSaleNumberStore.getState().slots[scope].blocks).toHaveLength(1)
    await refillBlock(scope, 'till-1', reserve)
    expect(reserve).toHaveBeenCalledTimes(1)
  })

  it('adds nothing when the reserve returns no name', async () => {
    await refillBlock(scope, 'till-1', async () => '')
    expect(useSaleNumberStore.getState().slots[scope]?.blocks ?? []).toEqual([])
  })

  it('keeps the open sale on its number until it is cleared, and works from the blocks with no network', () => {
    const numbers = useSaleNumberStore.getState()
    numbers.addBlock(scope, blockFrom('till-1', first)!)
    expect(numbers.ensureCurrent(scope, 'till-1')).toBe('SALE-2026-00001')
    expect(useSaleNumberStore.getState().ensureCurrent(scope, 'till-1')).toBe('SALE-2026-00001')
    useSaleNumberStore.getState().setCurrent(scope, undefined)
    expect(useSaleNumberStore.getState().ensureCurrent(scope, 'till-1')).toBe('SALE-2026-00002')
  })

  it('returns no number once every block is spent', () => {
    useSaleNumberStore.getState().addBlock(scope, { till: 'till-1', prefix: 'SALE-2026-', width: 5, next: 51, last: 50 })
    expect(useSaleNumberStore.getState().ensureCurrent(scope, 'till-1')).toBeUndefined()
  })
})
