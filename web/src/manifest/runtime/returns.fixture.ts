import type { ApplicationCatalog, ApplicationCatalogQuery } from '@/generated/engine-v2'
import { gateCatalog, gateOperation } from './session-gate.fixture'

const lineItems = { type: 'array', items: { type: 'object', properties: { item: { type: 'string' }, quantity: { type: 'number' }, unit_price: { type: 'number' }, amount: { type: 'number' } } } }
const refunds = { type: 'array', items: { type: 'object', properties: { method: { type: 'string', enum: ['Cash', 'Card'] }, amount: { type: 'number' }, reference: { type: 'string' }, currency: { type: 'string' } } } }
export const reasons = ['Damaged', 'Wrong item', 'Changed their mind', 'Other']

/** Register catalog with a lines query, a receipt lookup, a sale's payments, a line-entry lookup for names and a return operation.
 * `restock` publishes the restock flag on the return operation, as a later Engine release does. */
export function returnsCatalog(operations = 1, restock = false): ApplicationCatalog {
  const returns = Array.from({ length: operations }, (_, index) => gateOperation(`return_items${index || ''}`, {
    return_of: { type: 'string' }, register: { type: 'string' }, location: {}, till_session: { type: 'string' }, items: lineItems, payments: refunds,
    reason: { type: 'string', enum: reasons }, ...(restock && { restock: { type: 'boolean' } }),
  } as Record<string, { type?: string; enum?: string[] }>))
  const catalog = gateCatalog(returns)
  const base = catalog.published_queries[0]
  const query = (name: string, fields: string[], input: Record<string, unknown>) => {
    catalog.published_queries.push({ ...base, name, allowed_fields: fields, route: `/q/${name}`, input_schema: { id: `${name}.in`, version: 1 } } as ApplicationCatalogQuery)
    catalog.schemas.push({ ref: { id: `${name}.in`, version: 1 }, schema: { type: 'object', properties: input } } as ApplicationCatalog['schemas'][number])
  }
  query('receipt_lines', ['name', 'item', 'unit_price', 'sold_quantity', 'remaining_quantity'], { receipt: { type: 'string' } })
  query('refund_lookup', ['name', 'creation', 'customer', 'total', 'status'], { receipt: { type: 'string' }, location: { type: 'string' } })
  query('sale_payments', ['name', 'method', 'amount'], { sale: { type: 'string' } })
  const sell = catalog.published_operations.find((operation) => operation.operation === 'record_sale')!
  sell.presentation = { title: 'Sell', line_entry: { lines_path: 'items', lookup_query: 'desk.core~desk.till~item_search', lookup_input: 'term', item_map: { item: 'name', unit_price: 'price' }, quantity_field: 'quantity' } }
  return catalog
}

export const receiptLines = [
  { name: 'BAL-1', item: 'IT-1', unit_price: '0.10', sold_quantity: '3', remaining_quantity: '3' },
  { name: 'BAL-2', item: 'IT-2', unit_price: '19.99', sold_quantity: '3', remaining_quantity: '2' },
  { name: 'BAL-3', item: 'IT-3', unit_price: '5', sold_quantity: '1', remaining_quantity: '0' },
]
