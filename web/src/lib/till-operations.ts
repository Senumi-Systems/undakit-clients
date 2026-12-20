import type { ApplicationCatalog, ApplicationCatalogOperation, ApplicationCatalogQuery } from '@/generated/engine-v2'
import { checkoutCartItems, type CheckoutLine } from './checkout'
import type { CartItem } from './cart-store'

type Row = Record<string, unknown>

/** The till's published operations and query, found by owner module and input fields. Null where none or several match. */
export interface TillOperations {
  /** Reserves a block of sale numbers: its only input is the till session. */
  reserve?: ApplicationCatalogOperation
  /** Holds a sale under a preset sale number. */
  hold?: ApplicationCatalogOperation
  /** Voids a held sale: its inputs are the sale and the till session. */
  remove?: ApplicationCatalogOperation
  /** Lists the till's held sales. */
  heldQuery?: ApplicationCatalogQuery
  /** Lists one sale's lines by sale number: how the list recalls or renames a sale only the Engine holds. */
  saleItems?: ApplicationCatalogQuery
  /** The shift's sales by status and owner: the menu's sales count reads the Paid rows. */
  shiftSummary?: ApplicationCatalogQuery
}

const isRecord = (value: unknown): value is Row => value !== null && typeof value === 'object' && !Array.isArray(value)
const has = (fields: string[], ...wanted: string[]) => wanted.every((field) => fields.includes(field))

/** The property names of an operation's published input schema. */
export function inputProperties(catalog: ApplicationCatalog, operation: ApplicationCatalogOperation): Row {
  const document = catalog.schemas.find((entry) => entry.ref.id === operation.input_schema.id && entry.ref.version === operation.input_schema.version)
  return isRecord(document?.schema) && isRecord(document.schema.properties) ? document.schema.properties : {}
}

const only = <T>(matches: T[]): T | undefined => (matches.length === 1 ? matches[0] : undefined)

/**
 * Finds the till's operations by its session's owner module and the fields each takes, never by name. A kind with
 * more than one match is left out: the till does not guess which operation the Engine means.
 */
export function findTillOperations(catalog: ApplicationCatalog, ownerModuleId: string): TillOperations {
  const operations = catalog.published_operations
    .filter((operation) => operation.owner_module_id === ownerModuleId)
    .map((operation) => ({ operation, fields: Object.keys(inputProperties(catalog, operation)) }))
  const queries = catalog.published_queries.filter((query) => query.owner_module_id === ownerModuleId)
  const heldQueries = queries.filter((query) => has(query.allowed_fields, 'held_at', 'held_name'))
  return {
    reserve: only(operations.filter(({ fields }) => fields.length === 1 && has(fields, 'till_session')))?.operation,
    hold: only(operations.filter(({ fields }) => has(fields, 'sale_number', 'till_session')))?.operation,
    remove: only(operations.filter(({ fields }) => has(fields, 'sale', 'till_session') && !has(fields, 'sale_number')))?.operation,
    heldQuery: only(heldQueries),
    saleItems: only(queries.filter((query) => has(query.allowed_fields, 'item', 'quantity', 'unit_price'))),
    shiftSummary: only(queries.filter((query) => has(query.allowed_fields, 'status', 'sale_count'))),
  }
}

/**
 * A held sale's lines from the sale_items query, as cart lines. The item is a code: its name comes from `titles` (the
 * register's catalogue) and falls back to the code. Rows without an item or a quantity are left out.
 */
export function saleLines(rows: Row[], titles: Record<string, string> = {}): CartItem[] {
  return rows.flatMap((row) => {
    const product = typeof row.item === 'string' ? row.item : ''
    const quantity = Number(row.quantity)
    if (!product || !(quantity > 0)) return []
    const rate = row.unit_price === undefined || row.unit_price === null ? 0 : String(row.unit_price)
    return [{ product, product_name: titles[product] || product, rate, quantity, amount: Number(row.amount) || 0 }]
  })
}

/**
 * The hold_sale input: only the fields its published schema takes. Items go through the checkout line mapping, and
 * held_at is sent as a number or an ISO time, as the schema says.
 */
export function holdBody(catalog: ApplicationCatalog, operation: ApplicationCatalogOperation, values: Row & { items: CheckoutLine[]; held_at: number }): Row {
  const properties = inputProperties(catalog, operation)
  const body: Row = {}
  for (const [field, value] of Object.entries(values)) {
    if (!(field in properties)) continue
    if (field === 'items') body[field] = checkoutCartItems(value as CheckoutLine[], properties.items)
    else if (field === 'held_at') body[field] = isRecord(properties[field]) && properties[field].type === 'number' ? value : new Date(value as number).toISOString()
    else body[field] = value
  }
  return body
}
