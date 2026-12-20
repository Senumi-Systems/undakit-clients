import type { ApplicationCatalogQuery, BusinessScope, QueryResult } from '@/generated/engine-v2'
import { rowsFromResult } from '@/lib/published-queries'

/** Rows of the product query, exactly as the Engine returns them. Field names come from the view bindings. */
export type CatalogueRow = Record<string, unknown>

export interface CatalogueSnapshot {
  items: CatalogueRow[]
  /** Epoch milliseconds when the last complete load finished. */
  updatedAt: number
}

/** Per-device copy of the catalogue. IndexedDB in browsers; an injected store in tests. */
export interface CatalogueStore {
  get(key: string): Promise<CatalogueSnapshot | undefined>
  put(key: string, snapshot: CatalogueSnapshot): Promise<void>
}

/** One published query, read page by page. `key` names the site, scope, query and input. */
export interface CatalogueSource {
  key: string
  fetchPage(cursor: string | undefined): Promise<QueryResult>
}

export const CATALOGUE_MAX_ITEMS = 5_000
export const CATALOGUE_REFRESH_MS = 10 * 60_000

const DB_NAME = 'undakit-till-catalogue'
const STORE_NAME = 'catalogue'

/** Reads every page of the source until the Engine stops returning a cursor, capped at CATALOGUE_MAX_ITEMS. */
export async function loadCatalogue(source: CatalogueSource, now: () => number = Date.now): Promise<CatalogueSnapshot> {
  const items: CatalogueRow[] = []
  const seen = new Set<string>()
  let cursor: string | undefined
  do {
    const page = await source.fetchPage(cursor)
    const rows = rowsFromResult(page.data).rows
    items.push(...rows)
    if (items.length >= CATALOGUE_MAX_ITEMS) return { items: items.slice(0, CATALOGUE_MAX_ITEMS), updatedAt: now() }
    cursor = page.next_cursor || undefined
    // A page with no rows and a repeated cursor would loop forever; stop instead.
    if (cursor && (rows.length === 0 || seen.has(cursor))) break
    if (cursor) seen.add(cursor)
  } while (cursor)
  return { items, updatedAt: now() }
}

/** Loads the whole catalogue and stores it. A failed load throws and leaves the stored copy untouched. */
export async function syncCatalogue(source: CatalogueSource, store: CatalogueStore, now: () => number = Date.now): Promise<CatalogueSnapshot> {
  const snapshot = await loadCatalogue(source, now)
  await store.put(source.key, snapshot)
  return snapshot
}

/** Stable identity of one cached catalogue: site, business scope, published query and its input. */
export function catalogueKey(parts: { site: string; scope: BusinessScope; query: ApplicationCatalogQuery; input: Record<string, unknown> }): string {
  return [parts.site || 'host', JSON.stringify(parts.scope), `${parts.query.owner_module_id}/${parts.query.name}`, JSON.stringify(parts.input)].join('|')
}

/** IndexedDB store. Undefined when the browser has no usable IndexedDB. */
export function indexedDbStore(factory: IDBFactory | undefined): CatalogueStore | undefined {
  if (!factory) return undefined
  let database: Promise<IDBDatabase> | undefined
  const open = () => {
    database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(DB_NAME, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    return database
  }
  const run = async <T>(mode: IDBTransactionMode, call: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await open()
    return new Promise<T>((resolve, reject) => {
      const request = call(db.transaction(STORE_NAME, mode).objectStore(STORE_NAME))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }
  return {
    get: (key) => run<CatalogueSnapshot | undefined>('readonly', (store) => store.get(key)),
    put: async (key, snapshot) => { await run('readwrite', (store) => store.put(snapshot, key)) },
  }
}

/** Browser IndexedDB first, then a memory copy for this session when storage is refused or broken. */
export function catalogueStore(primary: CatalogueStore | undefined): CatalogueStore {
  const memory = new Map<string, CatalogueSnapshot>()
  return {
    async get(key) {
      try {
        const stored = await primary?.get(key)
        if (stored) return stored
      } catch {
        // Storage refused or broken: the memory copy below is the fallback.
      }
      return memory.get(key)
    },
    async put(key, snapshot) {
      memory.set(key, snapshot)
      try {
        await primary?.put(key, snapshot)
      } catch {
        // The memory copy still serves this session.
      }
    },
  }
}

let defaultStore: CatalogueStore | undefined

/** Shared store for the page: IndexedDB when available, otherwise memory. Reading the global can throw in locked-down browsers. */
export function defaultCatalogueStore(): CatalogueStore {
  defaultStore ??= catalogueStore(indexedDbStore(safeIndexedDb()))
  return defaultStore
}

function safeIndexedDb(): IDBFactory | undefined {
  try {
    return globalThis.indexedDB
  } catch {
    return undefined
  }
}
