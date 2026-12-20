import { stockLevel, keyField, type ProductBindings } from './till-product'
import type { CatalogueRow } from './till-catalogue'

/** Field the merged on-hand count is written to on each catalogue row. Products read it through the stock binding. */
export const TILL_STOCK_FIELD = '_till_stock'

/**
 * On-hand quantity per item key at one location: the stock rows at that location, summed per item.
 * Rows without a usable quantity or item are skipped. An unknown location (null, empty) gives an empty map.
 */
export function stockByItem(stockRows: CatalogueRow[], bindings: ProductBindings, location: string | null): Map<string, number> {
  const totals = new Map<string, number>()
  if (!location || !bindings.stock_item || !bindings.stock_quantity || !bindings.stock_location) return totals
  for (const row of stockRows) {
    if (String(row[bindings.stock_location] ?? '') !== location) continue
    const item = String(row[bindings.stock_item] ?? '')
    const quantity = stockLevel(row[bindings.stock_quantity])
    if (!item || quantity === null) continue
    totals.set(item, (totals.get(item) ?? 0) + quantity)
  }
  return totals
}

/**
 * Whether the stock rows track stock at the location: at least one row sits there. A shop that does not track
 * stock has no such row, so its stock is unknown rather than zero. An unknown location is never tracked.
 */
export function locationTracked(stockRows: CatalogueRow[], bindings: ProductBindings, location: string | null): boolean {
  const field = bindings.stock_location
  if (!location || !field) return false
  return stockRows.some((row) => String(row[field] ?? '') === location)
}

/**
 * Catalogue rows with the location's on-hand count written to TILL_STOCK_FIELD. Where the location is tracked,
 * an item with no row there counts zero. Where it is not (no session location, or no stock rows there at all),
 * the count is null: stock is unknown, so no count and no out-of-stock state is shown.
 */
export function withLocationStock(rows: CatalogueRow[], stockRows: CatalogueRow[], bindings: ProductBindings, location: string | null): CatalogueRow[] {
  if (!locationTracked(stockRows, bindings, location)) return rows.map((row) => ({ ...row, [TILL_STOCK_FIELD]: null }))
  const totals = stockByItem(stockRows, bindings, location)
  const field = keyField(bindings)
  return rows.map((row) => ({ ...row, [TILL_STOCK_FIELD]: totals.get(String(row[field] ?? '')) ?? 0 }))
}

/**
 * The on-hand count a line is short of, when the line asks for more than the stock the till saw when it was
 * added (the product row carries TILL_STOCK_FIELD). Null when stock is unknown or the quantity is covered.
 */
export function lineStockShort(line: { quantity: number; row?: unknown }): number | null {
  if (!line.row || typeof line.row !== 'object') return null
  const stock = stockLevel((line.row as CatalogueRow)[TILL_STOCK_FIELD])
  return stock !== null && line.quantity > stock ? stock : null
}
