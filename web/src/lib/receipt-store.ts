import { create } from 'zustand'
import type { CartItem } from './cart-store'
import type { TenderPayment } from './tender'

/** Dispatched when the cashier starts the next sale, so a phone cart sheet can close. */
export const NEW_SALE_EVENT = 'undakit:new-sale'

/** What the on-screen receipt needs, kept so it can be shown again without the Engine. */
export interface ReceiptSnapshot {
  operationRef: string
  executionId: string
  reference: string
  total: string
  change: string
  at: string
  lines: Array<{ label: string; quantity: number; amount: string }>
  payments: TenderPayment[]
}

const PREFIX = 'undakit-last-receipt-v1:'
const isText = (value: unknown): value is string => typeof value === 'string'
const isSnapshot = (value: unknown): value is ReceiptSnapshot => {
  const s = value as Partial<ReceiptSnapshot> | null
  return Boolean(s && typeof s === 'object' && isText(s.operationRef) && isText(s.executionId) && isText(s.total) && Array.isArray(s.lines) && Array.isArray(s.payments))
}

export function buildReceiptSnapshot(input: { operationRef: string; executionId: string; reference: string; total: string; change: string; items: CartItem[]; payments: TenderPayment[] }): ReceiptSnapshot {
  const { items, ...rest } = input
  return {
    ...rest,
    at: new Date().toISOString(),
    lines: items.map((item) => ({ label: String(item.product_name || item.name || item.product || 'Item'), quantity: item.quantity, amount: String(item.amount) })),
  }
}

const cache = new Map<string, ReceiptSnapshot | null>()
function hydrate(scopeKey: string): ReceiptSnapshot | undefined {
  if (!cache.has(scopeKey)) {
    try {
      const raw = globalThis.localStorage.getItem(PREFIX + encodeURIComponent(scopeKey))
      const value: unknown = raw ? JSON.parse(raw) : null
      cache.set(scopeKey, isSnapshot(value) ? value : null)
    } catch { cache.set(scopeKey, null) }
  }
  return cache.get(scopeKey) ?? undefined
}

interface ReceiptState { last: Record<string, ReceiptSnapshot>; save: (scopeKey: string, receipt: ReceiptSnapshot) => void }

/** The last confirmed receipt per actor and business scope, persisted so a reload can reprint it. */
export const useReceiptStore = create<ReceiptState>((set) => ({
  last: {},
  save: (scopeKey, receipt) => {
    if (!scopeKey) return
    cache.set(scopeKey, receipt)
    try { globalThis.localStorage.setItem(PREFIX + encodeURIComponent(scopeKey), JSON.stringify(receipt)) } catch { /* kept in memory only */ }
    set((state) => ({ last: { ...state.last, [scopeKey]: receipt } }))
  },
}))

export function useLastReceipt(scopeKey: string): ReceiptSnapshot | undefined {
  return useReceiptStore((state) => (scopeKey ? state.last[scopeKey] ?? hydrate(scopeKey) : undefined))
}

/** Drops in-memory receipts so the next read comes from storage (as after a page reload). */
export function resetReceiptMemory(): void {
  cache.clear()
  useReceiptStore.setState({ last: {} })
}
