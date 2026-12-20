import { useCallback, useEffect, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api/client'
import { useBusinessCatalog } from './business-catalog-context'
import { useCartStore, useScopedCart, type CartItem, type HeldCart } from './cart-store'
import { mergeHeld, queueHidden, queueHold, queueRemove, removedSales, staleHidden, syncHeld, useSyncQueueStore, type HeldEntry, type Run } from './till-held-sync'
import { findTillOperations, holdBody, saleLines, type TillOperations } from './till-operations'
import { useSaleNumberStore } from './till-numbers'
import { useTillNames } from './till-names'
import type { TillSession } from './till-session'

type Row = Record<string, unknown>
export type HoldOutcome = 'held' | 'empty' | 'full' | 'no-number'
const NO_QUEUE: never[] = []

/**
 * The register's held sales for the open till. Holds, recalls and deletes change the device list at once and queue
 * their Engine call; `sync` sends the queue, and a failed send is kept for the next pass with the same key.
 */
export function useTillHeld(session: TillSession | null) {
  const cart = useScopedCart()
  const catalog = useBusinessCatalog()
  const queryClient = useQueryClient()
  const { scopeKey } = cart
  const till = session?.till ?? ''
  const ownerModuleId = session?.ownerModuleId ?? ''
  const ops: TillOperations | null = useMemo(() => (catalog && ownerModuleId ? findTillOperations(catalog, ownerModuleId) : null), [catalog, ownerModuleId])
  const scoped = useMemo(() => (catalog ? api.forBusinessScope(catalog.business_scope) : null), [catalog])
  const run: Run | null = useMemo(() => (scoped ? (operation, input, key) => scoped.executePublishedOperation(operation, input, key) : null), [scoped])
  const queued = useSyncQueueStore((state) => (scopeKey ? state.queues[scopeKey] : undefined) ?? NO_QUEUE)
  const current = useSaleNumberStore((state) => (scopeKey ? state.slots[scopeKey]?.current : undefined))
  const heldQuery = ops?.heldQuery
  const served = useQuery({
    queryKey: ['till-held', scopeKey, till],
    enabled: !!scoped && !!heldQuery && !!till,
    queryFn: async () => {
      const result = await scoped!.executePublishedQuery(heldQuery!, { till_session: till }, undefined, heldQuery!.page_limit)
      return Array.isArray(result.data) ? result.data as Row[] : []
    },
  })

  useEffect(() => {
    if (!scopeKey) return
    useSyncQueueStore.getState().load(scopeKey)
    useSaleNumberStore.getState().load(scopeKey)
  }, [scopeKey])

  // The open sale's own number is hidden too: a recalled sale is open, not held, while it is being rung up.
  const hiddenSales = useMemo(() => new Set([...removedSales(queued), ...(current ? [current] : [])]), [queued, current])
  const entries: HeldEntry[] = useMemo(() => mergeHeld(cart.held, served.data ?? [], hiddenSales), [cart.held, served.data, hiddenSales])

  // A hidden sale whose Held row the Engine no longer lists has nothing left to hide.
  useEffect(() => {
    if (!scopeKey || !served.isSuccess) return
    const listed = new Set((served.data ?? []).map((row) => String(row.name)))
    for (const item of staleHidden(queued, listed)) useSyncQueueStore.getState().drop(scopeKey, item.key)
  }, [scopeKey, served.isSuccess, served.data, queued])

  /** Sends the queued work. A failure leaves it queued; the next pass retries with the same keys. */
  const sync = useCallback(async () => {
    if (!ops || !run || !scopeKey) return
    try {
      await syncHeld(scopeKey, ops, run)
    } catch {
      // Offline or the Engine did not answer: the queue keeps the work for the next pass.
    }
    await queryClient.invalidateQueries({ queryKey: ['till-held', scopeKey] })
  }, [ops, run, scopeKey, queryClient])

  const enqueueHeld = (entry: HeldCart | undefined) => {
    if (!entry || !ops?.hold || !catalog || !session || !scopeKey || !entry.saleNo) return
    try {
      const body = holdBody(catalog, ops.hold, {
        register: session.register, location: session.location, till_session: session.till, items: entry.items,
        held_name: entry.name, held_at: entry.createdAt, held_by: entry.heldBy, sale_number: entry.saleNo,
      })
      queueHold(scopeKey, entry.saleNo, session.till, `held-${entry.id}`, body)
    } catch {
      // The published hold_sale input does not take these lines: the sale stays on this device only.
    }
  }

  /** Holds the open sale under its number. The sale keeps the number; the next sale takes a new one. */
  const hold = (): HoldOutcome => {
    if (cart.items.length === 0) return 'empty'
    // Outside an open till there are no numbers and nothing to sync: the sale is held on this device only.
    const sale = session && scopeKey ? useSaleNumberStore.getState().ensureCurrent(scopeKey, session.till) : undefined
    if (session && !sale) return 'no-number'
    const outcome = cart.holdCart(sale)
    if (outcome !== 'held') return outcome
    const held = useCartStore.getState().readHeld(scopeKey)
    enqueueHeld(held[held.length - 1])
    void sync()
    return 'held'
  }

  /** Reads a sale's lines from the Engine. Null when the query is not published or the read fails. */
  const loadLines = async (sale: string | undefined): Promise<CartItem[] | null> => {
    if (!scoped || !ops?.saleItems || !sale) return null
    try {
      const result = await scoped.executePublishedQuery(ops.saleItems, { sale }, undefined, ops.saleItems.page_limit)
      return Array.isArray(result.data) ? saleLines(result.data as Row[], useTillNames.getState().titles) : null
    } catch {
      return null
    }
  }

  /** Recalls a held sale. The open sale, if it has lines, is held first; the recalled sale keeps its number. */
  const recallDevice = (entry: HeldEntry): boolean => {
    if (entry.fromServer || !scopeKey) return false
    const swapping = cart.items.length > 0
    const openSale = useSaleNumberStore.getState().slot(scopeKey).current
    if (!cart.recallHeld(entry.id, openSale)) return false
    useSaleNumberStore.getState().setCurrent(scopeKey, entry.saleNo)
    if (swapping) {
      const held = useCartStore.getState().readHeld(scopeKey)
      enqueueHeld(held[held.length - 1])
    }
    // The Engine keeps the Held record under its number (Held to Paid is not merged yet), so it is hidden, not voided.
    // A hold not yet posted is dropped: the sale is open now.
    const store = useSyncQueueStore.getState()
    const pending = store.queue(scopeKey).find((item) => item.key === `held-${entry.id}`)
    if (pending && !pending.posted) store.drop(scopeKey, pending.key)
    if (entry.saleNo && session) queueHidden(scopeKey, entry.saleNo, session.till)
    void sync()
    return true
  }

  /** Recalls any held sale. A sale only the Engine holds gets its lines first, then is recalled like a device hold. False when it could not. */
  const recall = async (entry: HeldEntry): Promise<boolean> => {
    if (!entry.fromServer) return recallDevice(entry)
    const items = await loadLines(entry.saleNo)
    if (!items) return false
    cart.receiveHeld({ id: entry.id, createdAt: entry.createdAt, name: entry.name, heldBy: entry.heldBy, saleNo: entry.saleNo, items })
    return recallDevice({ ...entry, fromServer: false, items })
  }

  /** Renames a held sale. An Engine-only sale is held again under the new name, with its lines read from the Engine. False when it could not. */
  const rename = async (entry: HeldEntry, name: string): Promise<boolean> => {
    if (!entry.fromServer) {
      cart.renameHeld(entry.id, name)
      return true
    }
    const items = await loadLines(entry.saleNo)
    if (!items || !ops?.hold || !catalog || !session || !scopeKey || !entry.saleNo) return false
    const body = holdBody(catalog, ops.hold, {
      register: session.register, location: session.location, till_session: session.till, items, held_name: name,
      held_at: entry.createdAt, held_by: entry.heldBy, sale_number: entry.saleNo,
    })
    queueHold(scopeKey, entry.saleNo, session.till, `rename-${entry.saleNo}-${Date.now()}`, body)
    void sync()
    return true
  }

  /** Deletes a held sale: from the device, and voided on the Engine. */
  const remove = (entry: HeldEntry) => {
    if (!entry.fromServer) cart.deleteHeld(entry.id)
    if (entry.saleNo && session) queueRemove(scopeKey, entry.saleNo, session.till)
    void sync()
  }

  return {
    ops, entries, current, sync, hold, recall, rename, remove,
    /** Whether an Engine-only sale can be recalled and renamed here: its lines and the rename operation are published. */
    remoteReady: !!ops?.saleItems && !!ops?.hold,
  }
}
