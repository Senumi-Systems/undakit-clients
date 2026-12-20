import { create } from 'zustand'

/**
 * Numbers per reserved block. The published reserve_numbers operation does not carry its size (its input is the till
 * session only, its output the first name), so this mirrors `size: 50` in config/pos/commands/reserve_numbers.yaml.
 * If the Engine changes that size, change this too.
 */
export const BLOCK_SIZE = 50
/** Reserve another block once this few numbers are left in the till's blocks. */
export const LOW_WATER = 10

const STORAGE_PREFIX = 'undakit-sale-numbers-v1:'

/** A reserved run of sale numbers for one till. `next` is the counter the next sale takes; `last` is the block's final counter. */
export interface NumberBlock {
  till: string
  prefix: string
  width: number
  next: number
  last: number
}

interface Slot {
  blocks: NumberBlock[]
  /** The open sale's number: taken on its first line, kept through a hold, cleared when the cart empties. */
  current?: string
}

/** Reads the block from the first sale name the Engine returns ("SALE-2026-00001"): the trailing digits are the counter. */
export function blockFrom(till: string, first: string): NumberBlock | null {
  const match = /^(.*?)(\d+)$/.exec(first)
  if (!match) return null
  const [, prefix, digits] = match
  const start = Number(digits)
  return { till, prefix, width: digits.length, next: start, last: start + BLOCK_SIZE - 1 }
}

/** Numbers still unused in a block. */
export const remaining = (block: NumberBlock) => block.last - block.next + 1

/** Takes the next number from the first block of the till that has one; null when every block is spent. */
export function takeNumber(blocks: NumberBlock[], till: string): { sale: string; blocks: NumberBlock[] } | null {
  const index = blocks.findIndex((block) => block.till === till && remaining(block) > 0)
  if (index < 0) return null
  const block = blocks[index]
  const sale = `${block.prefix}${String(block.next).padStart(block.width, '0')}`
  const updated = blocks.map((entry, position) => (position === index ? { ...block, next: block.next + 1 } : entry))
  return { sale, blocks: updated }
}

/** True when the till has no block, or its blocks hold no more than LOW_WATER numbers. */
export function needsBlock(blocks: NumberBlock[], till: string): boolean {
  return blocks.filter((block) => block.till === till).reduce((sum, block) => sum + remaining(block), 0) <= LOW_WATER
}

function readSlot(scopeKey: string): Slot {
  try {
    const raw = globalThis.localStorage.getItem(STORAGE_PREFIX + encodeURIComponent(scopeKey))
    const value = raw ? JSON.parse(raw) as Partial<Slot> : {}
    return { blocks: Array.isArray(value.blocks) ? value.blocks : [], current: typeof value.current === 'string' ? value.current : undefined }
  } catch {
    return { blocks: [] }
  }
}

function writeSlot(scopeKey: string, slot: Slot): void {
  try {
    globalThis.localStorage.setItem(STORAGE_PREFIX + encodeURIComponent(scopeKey), JSON.stringify(slot))
  } catch { /* storage may be blocked; numbers then last only for this page */ }
}

interface SaleNumberState {
  slots: Record<string, Slot>
  /** The scope's slot, read from storage when no change has been made in this page. Select only primitives from it. */
  slot: (scopeKey: string) => Slot
  /** Reads the scope's slot from storage into state once, so components select from state. */
  load: (scopeKey: string) => void
  addBlock: (scopeKey: string, block: NumberBlock) => void
  /** Returns the open sale's number, taking the next one from the till's blocks when the sale has none yet. */
  ensureCurrent: (scopeKey: string, till: string) => string | undefined
  setCurrent: (scopeKey: string, sale: string | undefined) => void
}

export const useSaleNumberStore = create<SaleNumberState>((set, get) => {
  const update = (scopeKey: string, change: (slot: Slot) => Slot) => {
    const next = change(get().slot(scopeKey))
    writeSlot(scopeKey, next)
    set((state) => ({ slots: { ...state.slots, [scopeKey]: next } }))
  }
  return {
    slots: {},
    slot: (scopeKey) => get().slots[scopeKey] ?? readSlot(scopeKey),
    load: (scopeKey) => {
      if (!get().slots[scopeKey]) set((state) => ({ slots: { ...state.slots, [scopeKey]: readSlot(scopeKey) } }))
    },
    addBlock: (scopeKey, block) => update(scopeKey, (slot) => ({ ...slot, blocks: [...slot.blocks, block] })),
    ensureCurrent: (scopeKey, till) => {
      const existing = get().slot(scopeKey).current
      if (existing) return existing
      const taken = takeNumber(get().slot(scopeKey).blocks, till)
      if (!taken) return undefined
      update(scopeKey, (slot) => ({ ...slot, blocks: taken.blocks, current: taken.sale }))
      return taken.sale
    },
    setCurrent: (scopeKey, sale) => update(scopeKey, (slot) => ({ ...slot, current: sale })),
  }
})

/** Reserves a block through `reserve` when the till is low on numbers. `reserve` returns the block's first sale name, or "" when it reserved nothing. */
export async function refillBlock(scopeKey: string, till: string, reserve: (till: string) => Promise<string>): Promise<void> {
  const store = useSaleNumberStore.getState()
  if (!needsBlock(store.slot(scopeKey).blocks, till)) return
  const first = await reserve(till)
  const block = first ? blockFrom(till, first) : null
  if (block) useSaleNumberStore.getState().addBlock(scopeKey, block)
}
