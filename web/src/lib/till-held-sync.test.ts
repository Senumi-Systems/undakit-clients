import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApplicationCatalogOperation, OperationReceipt } from '@/generated/engine-v2'
import type { HeldCart } from './cart-store'
import { mergeHeld, queueHidden, queueHold, queueRemove, removedSales, staleHidden, syncHeld, useSyncQueueStore, type Run } from './till-held-sync'
import type { TillOperations } from './till-operations'

const hold = { operation: 'hold_sale' } as ApplicationCatalogOperation
const remove = { operation: 'delete_held_sale' } as ApplicationCatalogOperation
const ops: TillOperations = { hold, remove }
const scope = 'scope-a'
type Row = Record<string, unknown>
const done = (): OperationReceipt => ({ status: 'completed', output: {}, output_schema: { id: 'out', version: 1 }, business_scope: { tenant_id: 't', kind: 'tenant' }, execution_id: 'e', operation_ref: 'r', revision: '1' })
const offline = () => Promise.reject(new TypeError('Failed to fetch'))
const body = { sale_number: 'SALE-2026-00001', till_session: 'TILL-1', items: [] }

/** A fake Engine: a held sale per sale number, posts and voids that are idempotent per key. */
function engine() {
  const held = new Set<string>()
  const keys = new Map<string, OperationReceipt>()
  const run = vi.fn<Run>(async (operation, input, key) => {
    if (keys.has(key)) return keys.get(key)!
    if (operation.operation === 'hold_sale') held.add(String(input.sale_number))
    else held.delete(String(input.sale))
    const receipt = done()
    keys.set(key, receipt)
    return receipt
  })
  return { held, run }
}

beforeEach(() => { vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }) })
afterEach(() => { useSyncQueueStore.setState({ queues: {} }); vi.unstubAllGlobals() })

describe('held sale sync', () => {
  it('posts a held sale with its key and clears the queue once the Engine has it', async () => {
    const server = engine()
    queueHold(scope, 'SALE-2026-00001', 'TILL-1', 'held-1', body)
    await syncHeld(scope, ops, server.run)
    expect(server.run).toHaveBeenCalledWith(hold, body, 'held-1')
    expect(server.held.has('SALE-2026-00001')).toBe(true)
    expect(useSyncQueueStore.getState().queue(scope)).toEqual([])
  })

  it('retries after an offline failure with the same key, so the Engine holds the sale once', async () => {
    const server = engine()
    queueHold(scope, 'SALE-2026-00001', 'TILL-1', 'held-1', body)
    const flaky = vi.fn<Run>().mockImplementationOnce(offline).mockImplementation(server.run)
    await expect(syncHeld(scope, ops, flaky)).rejects.toThrow('Failed to fetch')
    expect(useSyncQueueStore.getState().queue(scope)).toHaveLength(1)
    await syncHeld(scope, ops, flaky)
    expect(flaky.mock.calls.map((call) => call[2])).toEqual(['held-1', 'held-1'])
    expect(server.held.size).toBe(1)
    expect(useSyncQueueStore.getState().queue(scope)).toEqual([])
  })

  it('stops at an answer that is not final, and keeps the rest for the next pass', async () => {
    queueHold(scope, 'SALE-2026-00001', 'TILL-1', 'held-1', body)
    queueHold(scope, 'SALE-2026-00002', 'TILL-1', 'held-2', { ...body, sale_number: 'SALE-2026-00002' })
    const run = vi.fn<Run>(async () => ({ ...done(), status: 'outcome_unknown', error: { message: 'unknown' } }) as unknown as OperationReceipt)
    await syncHeld(scope, ops, run)
    expect(run).toHaveBeenCalledTimes(1)
    expect(useSyncQueueStore.getState().queue(scope)).toHaveLength(2)
  })

  it('keeps a hold the Engine did not complete queued, and sends it again with the same key', async () => {
    queueHold(scope, 'SALE-2026-00001', 'TILL-1', 'held-1', body)
    const refused = vi.fn<Run>(async () => ({ ...done(), status: 'rejected', error: { message: 'nope' } }) as unknown as OperationReceipt)
    await syncHeld(scope, ops, refused)
    expect(useSyncQueueStore.getState().queue(scope)).toHaveLength(1)
    const server = engine()
    await syncHeld(scope, ops, server.run)
    expect(server.run).toHaveBeenCalledWith(hold, body, 'held-1')
    expect(useSyncQueueStore.getState().queue(scope)).toEqual([])
  })

  it('re-holding a sale number updates the held sale rather than creating or refusing a second one', async () => {
    // A fake Engine with upsert by sale number: the last hold of a number wins.
    const rows = new Map<string, Row>()
    const upsert = vi.fn<Run>(async (_operation, input) => { rows.set(String(input.sale_number), input); return done() })
    queueHold(scope, 'SALE-2026-00001', 'TILL-1', 'held-1', { ...body, items: [{ quantity: 1 }] })
    await syncHeld(scope, ops, upsert)
    queueHold(scope, 'SALE-2026-00001', 'TILL-1', 'held-2', { ...body, items: [{ quantity: 3 }] })
    await syncHeld(scope, ops, upsert)
    expect(rows.size).toBe(1)
    expect(rows.get('SALE-2026-00001')?.items).toEqual([{ quantity: 3 }])
    expect(useSyncQueueStore.getState().queue(scope)).toEqual([])
  })

  it('clears a recalled sale\'s hidden marker only once the Engine no longer lists it as Held', () => {
    queueHidden(scope, 'SALE-2026-00004', 'TILL-1')
    const queue = useSyncQueueStore.getState().queue(scope)
    expect(staleHidden(queue, new Set(['SALE-2026-00004']))).toEqual([])
    expect(staleHidden(queue, new Set())).toHaveLength(1)
  })

  it('voids a held sale that is still queued by posting it first, then deleting it', async () => {
    const server = engine()
    queueHold(scope, 'SALE-2026-00001', 'TILL-1', 'held-1', body)
    queueRemove(scope, 'SALE-2026-00001', 'TILL-1')
    await syncHeld(scope, ops, server.run)
    expect(server.run.mock.calls.map((call) => call[0].operation)).toEqual(['hold_sale', 'delete_held_sale'])
    expect(server.run.mock.calls[1][1]).toEqual({ sale: 'SALE-2026-00001', till_session: 'TILL-1' })
    expect(server.held.size).toBe(0)
    expect(useSyncQueueStore.getState().queue(scope)).toEqual([])
  })

  it('hides a recalled sale without voiding it: nothing is sent, and the list hides its row', async () => {
    const server = engine()
    queueHidden(scope, 'SALE-2026-00004', 'TILL-1')
    await syncHeld(scope, ops, server.run)
    expect(server.run).not.toHaveBeenCalled()
    expect(removedSales(useSyncQueueStore.getState().queue(scope)).has('SALE-2026-00004')).toBe(true)
    expect(useSyncQueueStore.getState().queue(scope)).toHaveLength(1)
  })

  it('deletes a sale the Engine already holds, and keeps the delete queued while offline', async () => {
    queueRemove(scope, 'SALE-2026-00009', 'TILL-1')
    await expect(syncHeld(scope, ops, vi.fn<Run>(offline))).rejects.toThrow()
    expect(removedSales(useSyncQueueStore.getState().queue(scope)).has('SALE-2026-00009')).toBe(true)
    const server = engine()
    await syncHeld(scope, ops, server.run)
    expect(server.run).toHaveBeenCalledWith(remove, { sale: 'SALE-2026-00009', till_session: 'TILL-1' }, 'remove-remove-SALE-2026-00009')
    expect(useSyncQueueStore.getState().queue(scope)).toEqual([])
  })
})

const cart = (id: string, saleNo: string, createdAt: number): HeldCart => ({ id, createdAt, name: 'Walk-in', heldBy: 'Joseph K.', saleNo, items: [{ product: 'tea', quantity: 1, rate: 3, amount: 3 }] })

describe('merged held list', () => {
  it('shows a sale once even when the device and the Engine both have it', () => {
    const device = [cart('a', 'SALE-2026-00001', 2000)]
    const server = [
      { name: 'SALE-2026-00001', total: '3', held_at: new Date(2000).toISOString(), held_by: 'Joseph K.' },
      { name: 'SALE-2026-00002', total: '590', held_name: 'Mama Wambui', held_at: new Date(3000).toISOString(), held_by: 'Joseph K.' },
    ]
    const list = mergeHeld(device, server, new Set())
    expect(list.map((entry) => entry.saleNo)).toEqual(['SALE-2026-00002', 'SALE-2026-00001'])
    expect(list[0]).toMatchObject({ name: 'Mama Wambui', total: '590', fromServer: true, items: [] })
    expect(list[1].fromServer).toBeUndefined()
  })

  it('hides a sale queued for voiding, so a row still Held on the Engine does not come back', () => {
    const server = [{ name: 'SALE-2026-00003', total: '10', held_at: new Date(1000).toISOString() }]
    expect(mergeHeld([], server, new Set(['SALE-2026-00003']))).toEqual([])
    expect(mergeHeld([], server, new Set())).toHaveLength(1)
  })
})
