import { create } from 'zustand'
import type { ApplicationCatalogOperation, OperationReceipt } from '@/generated/engine-v2'
import type { CartItem, HeldCart } from './cart-store'
import type { TillOperations } from './till-operations'

type Row = Record<string, unknown>
const STORAGE_PREFIX = 'undakit-held-sync-v1:'

/**
 * One piece of work for the Engine: post a held sale (`body` set, `posted` once the Engine has it), and/or void it
 * (`remove`). `key` is the held sale's idempotency key, so a retry after a lost answer cannot create a second sale.
 */
export interface SyncItem {
  sale: string
  till: string
  key: string
  body?: Row
  posted: boolean
  remove: boolean
  /** A recalled sale: the Engine still lists it as Held, so the list hides it. Never sent. */
  hidden?: boolean
}

/** A held sale as the list shows it: a device cart, or a row the Engine holds (no items, a total from the query). */
export type HeldEntry = HeldCart & { total?: string; fromServer?: boolean }

export type Run = (operation: ApplicationCatalogOperation, input: Row, key: string) => Promise<OperationReceipt>

/** Receipts the Engine answers for good: retrying the same request would get the same answer. */
const settled = (receipt: OperationReceipt) => receipt.status === 'completed' || receipt.status === 'rejected' || receipt.status === 'conflict'

function readQueue(scopeKey: string): SyncItem[] {
  try {
    const raw = globalThis.localStorage.getItem(STORAGE_PREFIX + encodeURIComponent(scopeKey))
    const value: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(value) ? value as SyncItem[] : []
  } catch {
    return []
  }
}

function writeQueue(scopeKey: string, items: SyncItem[]): void {
  try {
    const key = STORAGE_PREFIX + encodeURIComponent(scopeKey)
    if (items.length) globalThis.localStorage.setItem(key, JSON.stringify(items))
    else globalThis.localStorage.removeItem(key)
  } catch { /* storage may be blocked; the queue then lasts for this page only */ }
}

interface SyncQueueState {
  queues: Record<string, SyncItem[]>
  /** The scope's queue, read from storage on first use. Select only from it, not whole objects. */
  queue: (scopeKey: string) => SyncItem[]
  /** Reads the scope's queue from storage into state once, for components to select from. */
  load: (scopeKey: string) => void
  put: (scopeKey: string, item: SyncItem) => void
  drop: (scopeKey: string, key: string) => void
  mark: (scopeKey: string, key: string, patch: Partial<SyncItem>) => void
}

export const useSyncQueueStore = create<SyncQueueState>((set, get) => {
  const replace = (scopeKey: string, items: SyncItem[]) => {
    writeQueue(scopeKey, items)
    set((state) => ({ queues: { ...state.queues, [scopeKey]: items } }))
  }
  return {
    queues: {},
    queue: (scopeKey) => get().queues[scopeKey] ?? readQueue(scopeKey),
    load: (scopeKey) => {
      if (!get().queues[scopeKey]) set((state) => ({ queues: { ...state.queues, [scopeKey]: readQueue(scopeKey) } }))
    },
    put: (scopeKey, item) => {
      const others = get().queue(scopeKey).filter((entry) => entry.key !== item.key)
      replace(scopeKey, [...others, item])
    },
    drop: (scopeKey, key) => replace(scopeKey, get().queue(scopeKey).filter((entry) => entry.key !== key)),
    mark: (scopeKey, key, patch) => replace(scopeKey, get().queue(scopeKey).map((entry) => (entry.key === key ? { ...entry, ...patch } : entry))),
  }
})

/** Queues a held sale for the Engine. Posting it again with the same key is safe. */
export function queueHold(scopeKey: string, sale: string, till: string, key: string, body: Row): void {
  useSyncQueueStore.getState().put(scopeKey, { sale, till, key, body, posted: false, remove: false })
}

/** Queues a void of a held sale. A sale that was never posted is posted first, then voided. */
export function queueRemove(scopeKey: string, sale: string, till: string): void {
  const store = useSyncQueueStore.getState()
  const existing = store.queue(scopeKey).find((entry) => entry.sale === sale && entry.till === till)
  store.put(scopeKey, existing ? { ...existing, remove: true } : { sale, till, key: `remove-${sale}`, posted: false, remove: true })
}

/** Sales the list must not show from the Engine: queued for voiding, or recalled (hidden) while still Held there. */
export function removedSales(queue: SyncItem[]): Set<string> {
  return new Set(queue.filter((entry) => entry.remove || entry.hidden).map((entry) => entry.sale))
}

/**
 * Recalled sales whose Held row the Engine no longer lists (it was paid or auto-voided): nothing left to hide, so
 * their markers are cleared. `listed` holds the sale numbers the Held query returned.
 */
export function staleHidden(queue: SyncItem[], listed: Set<string>): SyncItem[] {
  return queue.filter((entry) => entry.hidden && !listed.has(entry.sale))
}

/** Hides a recalled sale from the list until the Engine no longer lists it as Held. */
export function queueHidden(scopeKey: string, sale: string, till: string): void {
  useSyncQueueStore.getState().put(scopeKey, { sale, till, key: `hidden-${sale}`, posted: false, remove: false, hidden: true })
}

/**
 * Sends the queue in order and stops at the first answer that is not final, or the first failure that throws, so it
 * is retried later with the same keys. A held sale is removed from the queue once it is posted and not to be voided.
 */
export async function syncHeld(scopeKey: string, operations: TillOperations, run: Run): Promise<void> {
  const store = useSyncQueueStore.getState()
  for (const item of store.queue(scopeKey)) {
    if (item.hidden) continue
    if (item.body && !item.posted) {
      if (!operations.hold) return
      // Hold is an upsert by sale number, so a hold that is not completed stays queued and is sent again with its key.
      const receipt = await run(operations.hold, item.body, item.key)
      if (receipt.status !== 'completed') return
      // A posted hold that is not to be voided is done.
      if (!item.remove) {
        store.drop(scopeKey, item.key)
        continue
      }
      store.mark(scopeKey, item.key, { posted: true })
    } else if (!item.remove) {
      store.drop(scopeKey, item.key)
      continue
    }
    if (!operations.remove) return
    const receipt = await run(operations.remove, { sale: item.sale, till_session: item.till }, `remove-${item.key}`)
    if (!settled(receipt)) return
    store.drop(scopeKey, item.key)
  }
}

const timeOf = (value: unknown) => {
  const time = typeof value === 'string' ? Date.parse(value) : NaN
  return Number.isFinite(time) ? time : 0
}

/**
 * The held list: device carts, plus the Engine's held sales that no device cart already shows and that are not queued
 * for voiding. Newest first.
 */
export function mergeHeld(device: HeldCart[], server: Row[], removed: Set<string>): HeldEntry[] {
  const local = new Set(device.map((cart) => cart.saleNo).filter(Boolean))
  const remote: HeldEntry[] = server.flatMap((row) => {
    const sale = typeof row.name === 'string' ? row.name : ''
    if (!sale || local.has(sale) || removed.has(sale)) return []
    const at = timeOf(row.held_at)
    return [{
      id: `server:${sale}`,
      createdAt: at,
      name: typeof row.held_name === 'string' && row.held_name ? row.held_name : new Date(at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      heldBy: typeof row.held_by === 'string' ? row.held_by : '',
      saleNo: sale,
      items: [] as CartItem[],
      total: row.total === undefined || row.total === null ? undefined : String(row.total),
      fromServer: true,
    }]
  })
  return [...device, ...remote].sort((a, b) => b.createdAt - a.createdAt)
}
