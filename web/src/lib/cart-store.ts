import { useEffect } from 'react'
import { create } from 'zustand'
import { useAuthStore } from './auth-store'
import { navigationQueryKey } from './api/system'
import { useBusinessCatalog } from './business-catalog-context'
import { exactCartTotal } from './checkout'
import type { BusinessScope } from '@/generated/engine-v2'

export interface CartItem {
  name?: string
  product?: string
  product_name?: string
  quantity: number
  /** Exact decimal string from the Engine, or a number for legacy callers. */
  rate: number | string
  amount: number
  [key: string]: unknown
}

/** A held sale: cart lines, its name, when it was held and by whom. Never payment details. Holds reserve no stock. */
export interface HeldCart {
  id: string
  /** When the sale was held (ms). */
  createdAt: number
  /** Shown on the held list: the held time ("07:55 AM") until renamed. */
  name: string
  /** The cashier who held it (display name); empty when unknown. */
  heldBy: string
  /** The sale number from the till's block; the held sale keeps it. */
  saleNo?: string
  items: CartItem[]
}

export type HoldResult = 'held' | 'empty' | 'full'
/** Most carts a register keeps parked; a clear message is shown past it. */
export const HELD_LIMIT = 20

interface CartState {
  carts: Record<string, CartItem[]>
  held: Record<string, HeldCart[]>
  /** Line id last added or incremented per scope; the target of voidLast. */
  lastAdded: Record<string, string>
  /** Scopes whose sale just closed: the cart is empty and the receipt is showing until the next change. */
  settled: Record<string, boolean>
  readCart: (scopeKey: string) => CartItem[]
  addItem: (scopeKey: string, item: Partial<CartItem>) => void
  /**
   * Replaces the saved product row on each line (open sale and held sales) with the till's current one, matched
   * by line id. Quantity and price stay. Stock checks read the row, so a line added before stock arrived stops
   * reporting the old count. Nothing is written when no row changed.
   */
  refreshRows: (scopeKey: string, rows: ReadonlyMap<string, unknown>) => void
  increment: (scopeKey: string, line: string) => void
  decrement: (scopeKey: string, line: string) => void
  setQuantity: (scopeKey: string, line: string, quantity: number) => void
  removeLine: (scopeKey: string, line: string) => void
  voidLast: (scopeKey: string) => void
  clearCart: (scopeKey: string) => void
  readHeld: (scopeKey: string) => HeldCart[]
  /** Holds the active sale and clears it. */
  holdCart: (scopeKey: string, heldBy: string, saleNo?: string) => HoldResult
  /** Recalls a held sale and swaps it with the open sale, which is held first as "Swapped at HH:MM". */
  recallHeld: (scopeKey: string, id: string, heldBy: string, openSaleNo?: string) => boolean
  deleteHeld: (scopeKey: string, id: string) => void
  renameHeld: (scopeKey: string, id: string, name: string) => void
  /** Adds a held sale that came from the Engine, so it can be recalled like a device hold. */
  receiveHeld: (scopeKey: string, cart: HeldCart) => void
  /** Empties the cart after a confirmed sale; any later cart change starts the next sale. */
  settle: (scopeKey: string) => void
  total: (scopeKey: string) => number
}

const STORAGE_PREFIX = 'undakit-cart-v1:'
const HELD_PREFIX = 'undakit-held-v1:'
const hydrated = new Map<string, CartItem[]>()
const hydratedHeld = new Map<string, HeldCart[]>()

export function cartScopeKey(siteRoute: string, actorId: string, scope: BusinessScope): string {
  const business = scope.kind === 'legal_entity' ? `entity:${scope.legal_entity_id}` : 'tenant'
  return JSON.stringify([siteRoute, actorId, scope.tenant_id, business])
}

/** The held time as the till shows it: "07:55 AM". */
export function heldTimeLabel(at: number): string {
  return new Date(at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
}

export function lineId(item: Partial<CartItem>): string {
  return item.product || item.name || ''
}

function isStoredLine(value: unknown): value is CartItem {
  if (!value || typeof value !== 'object') return false
  const line = value as Partial<CartItem>
  return Number.isFinite(line.quantity) && (line.quantity as number) > 0 && Number.isFinite(Number(line.rate)) && Boolean(lineId(line))
}

function readStored(scopeKey: string): CartItem[] {
  try {
    const raw = globalThis.localStorage.getItem(STORAGE_PREFIX + encodeURIComponent(scopeKey))
    const value: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(value) && value.every(isStoredLine) ? value : []
  } catch {
    return []
  }
}

function writeStored(scopeKey: string, items: CartItem[]): void {
  try {
    const key = STORAGE_PREFIX + encodeURIComponent(scopeKey)
    if (items.length) globalThis.localStorage.setItem(key, JSON.stringify(items))
    else globalThis.localStorage.removeItem(key)
  } catch { /* storage may be blocked or full; the cart keeps working in memory */ }
}

function isStoredHeld(value: unknown): value is HeldCart {
  if (!value || typeof value !== 'object') return false
  const held = value as Partial<HeldCart>
  return typeof held.id === 'string' && Number.isFinite(held.createdAt) && Array.isArray(held.items) && held.items.length > 0 && held.items.every(isStoredLine)
}

/** Held sales saved before names existed keep their note as the name. */
function asHeld(value: HeldCart & { note?: string }): HeldCart {
  const name = value.name || value.note || heldTimeLabel(value.createdAt)
  return { id: value.id, createdAt: value.createdAt, name, heldBy: value.heldBy || '', saleNo: value.saleNo, items: value.items }
}

function readStoredHeld(scopeKey: string): HeldCart[] {
  try {
    const raw = globalThis.localStorage.getItem(HELD_PREFIX + encodeURIComponent(scopeKey))
    const value: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(value) ? value.filter(isStoredHeld).map(asHeld).slice(0, HELD_LIMIT) : []
  } catch {
    return []
  }
}

function writeStoredHeld(scopeKey: string, held: HeldCart[]): void {
  try {
    const key = HELD_PREFIX + encodeURIComponent(scopeKey)
    if (held.length) globalThis.localStorage.setItem(key, JSON.stringify(held))
    else globalThis.localStorage.removeItem(key)
  } catch { /* held carts keep working in memory */ }
}

function hydrateHeld(scopeKey: string): HeldCart[] {
  let held = hydratedHeld.get(scopeKey)
  if (!held) {
    held = readStoredHeld(scopeKey)
    hydratedHeld.set(scopeKey, held)
  }
  return held
}

/** Reads a scope's stored cart once, so selectors get a stable array until the first change. */
function hydrate(scopeKey: string): CartItem[] {
  let items = hydrated.get(scopeKey)
  if (!items) {
    items = readStored(scopeKey)
    hydrated.set(scopeKey, items)
  }
  return items
}

/** Drops in-memory carts so the next read comes from storage (as after a page reload). */
export function resetCartMemory(): void {
  hydrated.clear()
  hydratedHeld.clear()
  useCartStore.setState({ carts: {}, held: {}, lastAdded: {}, settled: {} })
}

const addQuantity = (quantity: number, delta: number) => Number((quantity + delta).toFixed(6))
const withQuantity = (item: CartItem, quantity: number): CartItem => (
  { ...item, quantity, amount: Number(exactCartTotal([{ ...item, quantity }])) }
)

/** The line with the current product row from rows, or the same line when it has no saved row or the row is unchanged. */
function withFreshRow(line: CartItem, rows: ReadonlyMap<string, unknown>): CartItem {
  if (line.row === undefined) return line
  const fresh = rows.get(lineId(line))
  if (fresh === undefined || JSON.stringify(fresh) === JSON.stringify(line.row)) return line
  return { ...line, row: fresh }
}

/** Lines with fresh rows, or null when none changed. */
function refreshed(lines: CartItem[], rows: ReadonlyMap<string, unknown>): CartItem[] | null {
  const next = lines.map((line) => withFreshRow(line, rows))
  return next.some((line, i) => line !== lines[i]) ? next : null
}

export const useCartStore = create<CartState>((set, get) => {
  const items = (scopeKey: string) => get().carts[scopeKey] ?? hydrate(scopeKey)
  const commit = (scopeKey: string, next: CartItem[], touched?: string) => {
    writeStored(scopeKey, next)
    set((state) => {
      const lastAdded = { ...state.lastAdded }
      if (touched && next.some((i) => lineId(i) === touched)) lastAdded[scopeKey] = touched
      else if (lastAdded[scopeKey] && !next.some((i) => lineId(i) === lastAdded[scopeKey])) delete lastAdded[scopeKey]
      return { carts: { ...state.carts, [scopeKey]: next }, lastAdded, settled: { ...state.settled, [scopeKey]: false } }
    })
  }
  const heldList = (scopeKey: string) => get().held[scopeKey] ?? hydrateHeld(scopeKey)
  const commitHeld = (scopeKey: string, next: HeldCart[]) => {
    writeStoredHeld(scopeKey, next)
    set((state) => ({ held: { ...state.held, [scopeKey]: next } }))
  }
  const parked = (cart: CartItem[], heldBy: string, name?: string, saleNo?: string): HeldCart => {
    const at = Date.now()
    return { id: `${at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`, createdAt: at, name: name || heldTimeLabel(at), heldBy, saleNo, items: cart }
  }
  const change = (scopeKey: string, line: string, quantity: (current: number) => number, touched?: string) => {
    if (!scopeKey || !line) return
    const next = items(scopeKey).flatMap((i) => {
      if (lineId(i) !== line) return [i]
      const q = quantity(i.quantity)
      return q > 0 ? [withQuantity(i, q)] : []
    })
    commit(scopeKey, next, touched)
  }

  return {
    carts: {},
    held: {},
    lastAdded: {},
    settled: {},
    readCart: (scopeKey) => items(scopeKey),

    addItem: (scopeKey, item) => {
      if (!scopeKey) return
      const id = lineId(item)
      const delta = item.quantity || 1
      if (id && items(scopeKey).some((i) => lineId(i) === id)) {
        // Tapping a product again also takes its current row, so the line's stock is the till's latest.
        const rows = item.row === undefined ? new Map<string, unknown>() : new Map([[id, item.row]])
        const next = items(scopeKey).map((i) => (lineId(i) === id ? withQuantity(withFreshRow(i, rows), addQuantity(i.quantity, delta)) : i))
        return commit(scopeKey, next, id)
      }
      const line = { ...item, quantity: delta } as CartItem
      commit(scopeKey, [...items(scopeKey), withQuantity(line, delta)], id)
    },
    refreshRows: (scopeKey, rows) => {
      if (!scopeKey || rows.size === 0) return
      // Only rows change: the sale is not touched, so lastAdded and the settled receipt stay as they are.
      const cart = refreshed(items(scopeKey), rows)
      if (cart) {
        writeStored(scopeKey, cart)
        set((state) => ({ carts: { ...state.carts, [scopeKey]: cart } }))
      }
      let heldChanged = false
      const held = heldList(scopeKey).map((h) => {
        const lines = refreshed(h.items, rows)
        if (!lines) return h
        heldChanged = true
        return { ...h, items: lines }
      })
      if (heldChanged) commitHeld(scopeKey, held)
    },
    increment: (scopeKey, line) => change(scopeKey, line, (q) => addQuantity(q, 1), line),
    decrement: (scopeKey, line) => change(scopeKey, line, (q) => addQuantity(q, -1)),
    setQuantity: (scopeKey, line, quantity) => change(scopeKey, line, () => (Number.isFinite(quantity) ? quantity : 0)),
    removeLine: (scopeKey, line) => change(scopeKey, line, () => 0),
    voidLast: (scopeKey) => {
      const current = items(scopeKey)
      const target = get().lastAdded[scopeKey] || lineId(current[current.length - 1] ?? {})
      if (target) change(scopeKey, target, () => 0)
    },
    clearCart: (scopeKey) => commit(scopeKey, []),
    readHeld: (scopeKey) => (scopeKey ? heldList(scopeKey) : []),
    holdCart: (scopeKey, heldBy, saleNo) => {
      const cart = scopeKey ? items(scopeKey) : []
      if (cart.length === 0) return 'empty'
      if (heldList(scopeKey).length >= HELD_LIMIT) return 'full'
      commitHeld(scopeKey, [...heldList(scopeKey), parked(cart, heldBy, undefined, saleNo)])
      commit(scopeKey, [])
      return 'held'
    },
    recallHeld: (scopeKey, id, heldBy, openSaleNo) => {
      const target = scopeKey ? heldList(scopeKey).find((h) => h.id === id) : undefined
      if (!target) return false
      const current = items(scopeKey)
      const rest = heldList(scopeKey).filter((h) => h.id !== id)
      const swapped = current.length ? [...rest, parked(current, heldBy, `Swapped at ${heldTimeLabel(Date.now())}`, openSaleNo)] : rest
      commitHeld(scopeKey, swapped)
      commit(scopeKey, target.items)
      return true
    },
    deleteHeld: (scopeKey, id) => {
      if (scopeKey && heldList(scopeKey).some((h) => h.id === id)) commitHeld(scopeKey, heldList(scopeKey).filter((h) => h.id !== id))
    },
    renameHeld: (scopeKey, id, name) => {
      const text = name.trim().slice(0, 40)
      if (scopeKey) commitHeld(scopeKey, heldList(scopeKey).map((h) => (h.id === id ? { ...h, name: text || heldTimeLabel(h.createdAt) } : h)))
    },
    receiveHeld: (scopeKey, cart) => {
      if (scopeKey) commitHeld(scopeKey, [...heldList(scopeKey), cart])
    },
    settle: (scopeKey) => {
      if (!scopeKey) return
      commit(scopeKey, [])
      set((state) => ({ settled: { ...state.settled, [scopeKey]: true } }))
    },
    total: (scopeKey) => Number(exactCartTotal(items(scopeKey))),
  }
})

/** Returns cart state bound to the current site, authenticated actor and Engine scope. */
export function useScopedCart() {
  const catalog = useBusinessCatalog()
  const actorId = useAuthStore((state) => state.user?.name ?? '')
  const actorName = useAuthStore((state) => state.user?.full_name || state.user?.name || '')
  const siteRoute = navigationQueryKey()[1]
  const scopeKey = catalog && actorId ? cartScopeKey(siteRoute, actorId, catalog.business_scope) : ''
  const items = useCartStore((state) => scopeKey ? state.carts[scopeKey] ?? hydrate(scopeKey) : EMPTY_ITEMS)
  const lastAdded = useCartStore((state) => scopeKey ? state.lastAdded[scopeKey] ?? '' : '')
  const held = useCartStore((state) => scopeKey ? state.held[scopeKey] ?? hydrateHeld(scopeKey) : EMPTY_HELD)
  const settled = useCartStore((state) => Boolean(scopeKey && state.settled[scopeKey]))
  const store = useCartStore.getState
  return {
    scopeKey, items, lastAdded, held, settled,
    addItem: (item: Partial<CartItem>) => store().addItem(scopeKey, item),
    refreshRows: (rows: ReadonlyMap<string, unknown>) => store().refreshRows(scopeKey, rows),
    increment: (line: string) => store().increment(scopeKey, line),
    decrement: (line: string) => store().decrement(scopeKey, line),
    setQuantity: (line: string, quantity: number) => store().setQuantity(scopeKey, line, quantity),
    removeLine: (line: string) => store().removeLine(scopeKey, line),
    voidLast: () => store().voidLast(scopeKey),
    clearCart: () => store().clearCart(scopeKey),
    holdCart: (saleNo?: string) => store().holdCart(scopeKey, actorName, saleNo),
    recallHeld: (id: string, openSaleNo?: string) => store().recallHeld(scopeKey, id, actorName, openSaleNo),
    deleteHeld: (id: string) => store().deleteHeld(scopeKey, id),
    renameHeld: (id: string, note: string) => store().renameHeld(scopeKey, id, note),
    receiveHeld: (cart: HeldCart) => store().receiveHeld(scopeKey, cart),
    settle: () => store().settle(scopeKey),
    total: () => store().total(scopeKey),
  }
}

/**
 * Keeps the cart's saved product rows in step with the product rows the till has loaded, keyed by line id
 * (see refreshRows). Pass a memoised map so it runs only when the rows change.
 */
export function useFreshCartRows(scopeKey: string, rows: ReadonlyMap<string, unknown>): void {
  useEffect(() => { useCartStore.getState().refreshRows(scopeKey, rows) }, [scopeKey, rows])
}

const EMPTY_ITEMS: CartItem[] = []
const EMPTY_HELD: HeldCart[] = []
