import { exactDecimalText } from './decimal-input'
import { normalizeText, type SearchBindings } from './till-search'
import type { CatalogueRow } from './till-catalogue'

/** Field names from the register view's bindings. Only the key falls back to a default; every other field is optional. */
export interface ProductBindings {
  key?: string
  title?: string
  local_name?: string
  shelf_code?: string
  barcode?: string
  sku?: string
  price?: string
  stock?: string
  /** Stock resource role: the item key, quantity and location fields of each stock row. */
  stock_item?: string
  stock_quantity?: string
  stock_location?: string
  category?: string
  category_label_field?: string
  favourite?: string
  subtitle?: string
  image?: string
  rank_key?: string
}

/** A catalogue row read through the bindings, ready to show. */
export interface Product {
  key: string
  title: string
  /** The title without its size, which has its own slot on the till. */
  name: string
  size: string
  category: string
  code: string
  /** The barcode, shown in the meta line when a search is a barcode. */
  barcode: string
  /** Exact decimal string, as the Engine sends it; null when the price is missing. */
  rate: string | null
  /** Stock on hand; null when the view does not bind stock. */
  stock: number | null
  outOfStock: boolean
  lowStock: boolean
  row: CatalogueRow
}

/** Stock below this count is shown in amber, as the till design draws it. */
export const LOW_STOCK = 10

export function searchBindingsFrom(bindings: ProductBindings): SearchBindings {
  return {
    key: keyField(bindings),
    title: bindings.title || keyField(bindings),
    localName: bindings.local_name,
    shelfCode: bindings.shelf_code,
    barcode: bindings.barcode || bindings.sku,
    stock: bindings.stock,
  }
}

export function keyField(bindings: ProductBindings): string {
  return bindings.key || 'name'
}

/** "Jogoo maize flour 2 kg" with size "2 kg" is "Jogoo maize flour". A title that is only the size stays as it is. */
export function nameWithoutSize(title: string, size: string): string {
  const unit = size.trim()
  if (!unit) return title.trim()
  const escaped = unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').split(/\s+/).join('\\s+')
  return title.trim().replace(new RegExp(`(?<=\\S)\\s+${escaped}$`, 'i'), '')
}

function text(row: CatalogueRow, field: string | undefined): string {
  if (!field) return ''
  const value = row[field]
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

/** Stock as a number, or null when the field is absent or blank. */
export function stockLevel(value: unknown): number | null {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) return null
  const level = Number(value)
  return Number.isFinite(level) ? level : null
}

export function productFromRow(row: CatalogueRow, bindings: ProductBindings): Product {
  const key = String(row[keyField(bindings)] ?? '')
  const stock = bindings.stock ? stockLevel(row[bindings.stock]) : null
  return {
    key,
    title: text(row, bindings.title) || key,
    name: nameWithoutSize(text(row, bindings.title) || key, text(row, bindings.subtitle)),
    size: text(row, bindings.subtitle),
    category: text(row, bindings.category),
    code: text(row, bindings.shelf_code) || text(row, bindings.sku),
    barcode: text(row, bindings.barcode || bindings.sku),
    rate: bindings.price ? exactDecimalText(row[bindings.price]) : null,
    stock,
    outOfStock: stock !== null && stock <= 0,
    lowStock: stock !== null && stock > 0 && stock < LOW_STOCK,
    row,
  }
}

/** Best-seller position per key from a rank resource that is already in best-first order. Absent when the rank resource is not bound. */
export function rankPositions(rankRows: CatalogueRow[] | undefined, bindings: ProductBindings): Map<string, number> | undefined {
  if (!rankRows) return undefined
  const field = bindings.rank_key || keyField(bindings)
  const ranks = new Map<string, number>()
  rankRows.forEach((row, index) => {
    const key = String(row[field] ?? '')
    if (key && !ranks.has(key)) ranks.set(key, index + 1)
  })
  return ranks
}

export interface TitlePart {
  text: string
  hit: boolean
}

/** Splits a title into plain and matched words. A word is matched when it starts with any typed word. */
export function titleParts(title: string, query: string): TitlePart[] {
  const tokens = normalizeText(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const parts: TitlePart[] = []
  let last = 0
  for (const match of title.matchAll(/[\p{L}\p{N}]+/gu)) {
    const start = match.index ?? 0
    const word = normalizeText(match[0])
    const hit = tokens.some((token) => word.startsWith(token))
    if (start > last) parts.push({ text: title.slice(last, start), hit: false })
    parts.push({ text: match[0], hit })
    last = start + match[0].length
  }
  if (last < title.length) parts.push({ text: title.slice(last), hit: false })
  return parts
}

/** "Sold 2 min ago", "Sold 1 hour ago", "Sold yesterday" for a sale time in epoch milliseconds. */
export function soldAgo(at: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - at) / 60_000)
  if (minutes < 60) return `Sold ${Math.max(1, minutes)} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours === 1) return 'Sold 1 hour ago'
  if (hours < 24) return `Sold ${hours} hours ago`
  if (hours < 48) return 'Sold yesterday'
  return `Sold ${Math.floor(hours / 24)} days ago`
}

/** Favourite position from the favourite binding: a number orders the tiles; a plain flag keeps catalogue order. */
export function favouritePosition(value: unknown): number | undefined {
  if (value === true) return Number.MAX_SAFE_INTEGER
  const position = exactDecimalText(value)
  return position === null || Number(position) <= 0 ? undefined : Number(position)
}

const titleOrder = new Intl.Collator(undefined, { sensitivity: 'base' })

/** Best sellers first (rank position; unranked last), then in stock before out of stock, then by title. */
export function bestSellersFirst(ranks?: ReadonlyMap<string, number>): (a: Product, b: Product) => number {
  const rankOf = (product: Product) => ranks?.get(product.key) ?? Number.MAX_SAFE_INTEGER
  return (a, b) => (rankOf(a) - rankOf(b))
    || Number(a.outOfStock) - Number(b.outOfStock)
    || titleOrder.compare(a.title, b.title)
}

/** Products the owner marked as favourites, in the owner's fixed order. */
export function favouriteProducts(products: Product[], favouriteField: string | undefined, limit: number): Product[] {
  if (!favouriteField) return []
  return products
    .map((product) => ({ product, position: favouritePosition(product.row[favouriteField]) }))
    .filter((entry): entry is { product: Product; position: number } => entry.position !== undefined)
    .sort((a, b) => a.position - b.position)
    .slice(0, limit)
    .map((entry) => entry.product)
}

export interface CategoryGroup {
  value: string
  label: string
  count: number
}

/** Labels from the categories resource, keyed by its row name; a category with no label shows its own value. */
export function categoryLabels(rows: CatalogueRow[] | undefined, labelField: string | undefined): Map<string, string> {
  const labels = new Map<string, string>()
  if (!rows || !labelField) return labels
  for (const row of rows) {
    const label = row[labelField]
    if (typeof row.name === 'string' && typeof label === 'string' && label.trim() !== '') labels.set(row.name, label.trim())
  }
  return labels
}

/** One tile per category, in label order. Products with no category are not listed. */
export function categoryGroups(products: Product[], labels: ReadonlyMap<string, string>): CategoryGroup[] {
  const counts = new Map<string, number>()
  for (const product of products) {
    if (product.category) counts.set(product.category, (counts.get(product.category) ?? 0) + 1)
  }
  return [...counts]
    .map(([value, count]) => ({ value, label: labels.get(value) ?? value, count }))
    .sort((a, b) => titleOrder.compare(a.label, b.label))
}

export interface RecentItem {
  product: Product
  at: number
}

/** Recent sales resolved against the catalogue. A product no longer in the catalogue is skipped. */
export function recentProducts(sales: Array<{ key: string; at: number }>, products: Product[], limit: number): RecentItem[] {
  const byKey = new Map(products.map((product) => [product.key, product]))
  const items: RecentItem[] = []
  for (const sale of sales) {
    const product = byKey.get(sale.key)
    if (product && items.length < limit) items.push({ product, at: sale.at })
  }
  return items
}

/** What narrows the finder's list: every product, the owner's favourites, this device's recent sales, or one category. */
export type TillFilter =
  | { kind: 'all' }
  | { kind: 'favourites' }
  | { kind: 'recent' }
  | { kind: 'category'; value: string }

export const ALL_PRODUCTS: TillFilter = { kind: 'all' }

export function sameFilter(a: TillFilter, b: TillFilter): boolean {
  return a.kind === b.kind && (a.kind !== 'category' || (b.kind === 'category' && a.value === b.value))
}

/** The products a filter keeps, in the order the finder lists them: favourites in the owner's order, recent newest first, the rest best sellers first. */
export function productsInFilter(products: Product[], filter: TillFilter, lists: { favourites: Product[]; recent: RecentItem[]; ranks?: ReadonlyMap<string, number> }): Product[] {
  const { favourites, recent, ranks } = lists
  if (filter.kind === 'favourites') return favourites
  if (filter.kind === 'recent') return recent.map((item) => item.product)
  const kept = filter.kind === 'category' ? products.filter((product) => product.category === filter.value) : [...products]
  return kept.sort(bestSellersFirst(ranks))
}
