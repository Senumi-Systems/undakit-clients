import { UndakitApiError } from '@/lib/api/client'

function fieldMessages(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(fieldMessages)
  if (!value || typeof value !== 'object') return []
  const record = value as Record<string, unknown>
  const ownMessage = typeof record.message === 'string' ? [record.message] : []
  return [...ownMessage, ...fieldMessages(record.fields)]
}

export function saleFailureMessage(error: unknown): string {
  if (!(error instanceof UndakitApiError)) {
    return error instanceof Error ? error.message : 'The sale could not be completed. Check the basket and try again.'
  }

  const messages = fieldMessages(error.details?.fields)
  if (messages.length) return messages.join(' ')

  const code = error.code.toLowerCase()
  if (code.includes('idempotency_key_reused')) {
    return 'This checkout conflicted with an earlier attempt. Your basket is still here; try again.'
  }
  if (code.includes('validation_failed') || code.includes('validation.failed')) {
    return 'The sale could not be completed because an item quantity or available stock changed. Refresh the products, check the basket, and try again.'
  }
  return error.message || 'The sale could not be completed. Check the basket and try again.'
}

export function validatePOSCart(items: readonly unknown[]): string | null {
  if (items.length === 0) return 'Add at least one product before completing the sale.'
  let total = 0
  for (const value of items) {
    if (!value || typeof value !== 'object') return 'A basket item is invalid. Remove it and add the product again.'
    const item = value as Record<string, unknown>
    const name = typeof item.product_name === 'string' && item.product_name.trim()
      ? item.product_name.trim()
      : String(item.product || item.name || 'This product')
    const quantity = Number(item.quantity)
    if (!Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity <= 0) {
      return `${name}: quantity must be a whole number greater than zero.`
    }
    const row = item.row && typeof item.row === 'object' ? item.row as Record<string, unknown> : item
    const price = Number(item.rate ?? row.selling_price)
    if (!Number.isFinite(price) || price < 0) {
      return `${name}: selling price must be a valid amount of zero or more.`
    }
    const lineAmount = quantity * price
    if (!Number.isFinite(lineAmount)) return `${name}: line amount is too large to process.`
    total += lineAmount
    if (!Number.isFinite(total)) return 'Sale total is too large to process.'
    const stockValue = row.stock_qty
    if (stockValue !== undefined && stockValue !== null && stockValue !== '') {
      const available = Number(stockValue)
      if (Number.isFinite(available) && quantity > available) {
        return `${name}: only ${available} in stock. Reduce the quantity and try again.`
      }
    }
  }
  return null
}
