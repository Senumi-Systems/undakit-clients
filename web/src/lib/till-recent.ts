/** How many distinct products the recent list keeps. */
export const RECENT_LIMIT = 6

const PREFIX = 'undakit-till-recent-v1:'

/** A product sold on this device: its key and the sale time in epoch milliseconds. */
export interface RecentSale {
  key: string
  at: number
}

// Session copy: keeps the list for this page when storage is refused or broken.
const memory = new Map<string, RecentSale[]>()

function isSale(value: unknown): value is RecentSale {
  const sale = value as Partial<RecentSale> | null
  return Boolean(sale && typeof sale === 'object' && typeof sale.key === 'string' && typeof sale.at === 'number')
}

/** Newest first. Empty when nothing was sold on this device for this scope. */
export function readRecentSales(scopeKey: string): RecentSale[] {
  if (!scopeKey) return []
  try {
    const raw = globalThis.localStorage.getItem(PREFIX + encodeURIComponent(scopeKey))
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed.filter(isSale) : []
    }
  } catch {
    // Storage refused or corrupt: the session copy below is the fallback.
  }
  return memory.get(scopeKey) ?? []
}

/** Puts the products of a settled sale at the front, once each, and keeps the newest RECENT_LIMIT. */
export function recordRecentSales(scopeKey: string, keys: string[], now: number = Date.now()): void {
  if (!scopeKey || keys.length === 0) return
  const latest: RecentSale[] = []
  for (const sale of [...keys.filter(Boolean).map((key) => ({ key, at: now })), ...readRecentSales(scopeKey)]) {
    if (latest.length < RECENT_LIMIT && !latest.some((kept) => kept.key === sale.key)) latest.push(sale)
  }
  memory.set(scopeKey, latest)
  try {
    globalThis.localStorage.setItem(PREFIX + encodeURIComponent(scopeKey), JSON.stringify(latest))
  } catch {
    // The session copy still serves this page.
  }
}
