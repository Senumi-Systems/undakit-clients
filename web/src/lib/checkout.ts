import type { ApplicationCatalog, ApplicationCatalogOperation, BusinessRef, BusinessScope, OperationReceipt } from '@/generated/engine-v2'
import { decodeContract } from '@/generated/engine-v2'

export type CheckoutLine = { product?: string; name?: string; quantity: number; rate: number | string; [key: string]: unknown }

export function exactCartTotal(items: CheckoutLine[]): string {
  const values = items.map((item) => multiplyDecimals(decimalParts(item.rate), decimalParts(item.quantity)))
  if (values.length === 0) return '0'
  const scale = Math.max(...values.map((value) => value.scale))
  const total = values.reduce((sum, value) => sum + value.value * 10n ** BigInt(scale - value.scale), 0n)
  return formatDecimal(total, scale)
}

/**
 * Passes the open sale's reserved number as sale_number when the published input schema takes one: record_sale settles
 * a held sale under that number, or creates the sale under it. A schema without the input is left as it is.
 */
export function saleNumberField(properties: Record<string, unknown>, saleNumber: string): Record<string, string> {
  if (!saleNumber || !('sale_number' in properties)) return {}
  if (record(properties.sale_number).type !== 'string') throw new Error('The sale_number input in the checkout schema is not a string.')
  return { sale_number: saleNumber }
}

export function checkoutInput(
  catalog: ApplicationCatalog,
  operation: ApplicationCatalogOperation,
  items: CheckoutLine[],
  currency: string,
  paymentMethod: string,
  bindings: Record<string, string | undefined>,
  phone: string,
  saleNumber = '',
): Record<string, unknown> {
  const contract = operation.checkout
  if (!contract) throw new Error('The selected operation does not publish a checkout contract.')
  const schemaDocument = catalog.schemas.find((document) => document.ref.id === operation.input_schema.id && document.ref.version === operation.input_schema.version)
  if (!schemaDocument) throw new Error('The authorized catalog did not include the checkout operation input schema.')
  const schema = record(schemaDocument.schema)
  const properties = record(schema.properties)
  if (schema.type !== 'object' || !Object.keys(properties).length) throw new Error('The checkout operation input schema has no usable object properties.')
  const mapped = contract.input
  for (const [field, type] of [[mapped.cart_items, 'array'], [mapped.requested_total, 'string'], [mapped.currency, 'string'], [mapped.payment_method, 'string']] as const) {
    if (!properties[field] || record(properties[field]).type !== type) throw new Error(`Checkout contract input mapping ${field} does not match its published schema.`)
  }
  if (mapped.customer_phone && (!properties[mapped.customer_phone] || record(properties[mapped.customer_phone]).type !== 'string')) {
    throw new Error(`Checkout contract input mapping ${mapped.customer_phone} does not match its published schema.`)
  }
  for (const field of [mapped.customer_ref, mapped.register_ref, mapped.shift_ref, mapped.till_session_ref]) {
    if (field && !properties[field]) throw new Error(`Checkout contract reference mapping ${field} is absent from its published schema.`)
  }
  const input: Record<string, unknown> = {
    [mapped.cart_items]: checkoutCartItems(items, properties[mapped.cart_items]),
    [mapped.requested_total]: exactCartTotal(items),
    [mapped.currency]: currency,
    [mapped.payment_method]: paymentMethod,
  }
  if (mapped.customer_phone) {
    if (phone.trim()) input[mapped.customer_phone] = phone.trim()
  } else if (phone.trim()) {
    throw new Error('This checkout operation does not accept a customer phone number.')
  }
  for (const [binding, field] of [
    ['customer_ref', mapped.customer_ref],
    ['register_ref', mapped.register_ref],
    ['shift_ref', mapped.shift_ref],
    ['till_session_ref', mapped.till_session_ref],
  ] as const) {
    if (!field) continue
    const raw = bindings[binding]
    if (raw) input[field] = decodeScopedBusinessRef(raw, catalog.business_scope)
  }
  Object.assign(input, saleNumberField(properties, saleNumber))
  const required = Array.isArray(schema.required) ? schema.required.filter((value): value is string => typeof value === 'string') : []
  const missing = required.filter((field) => !Object.prototype.hasOwnProperty.call(input, field))
  if (missing.length) throw new Error(`The checkout contract does not map required input fields: ${missing.join(', ')}.`)
  return input
}

export function checkoutOutcomeStates(receipt: OperationReceipt, operation: ApplicationCatalogOperation): Array<{ kind: string; status: string; reference?: string }> {
  const output = record('output' in receipt ? receipt.output : undefined)
  return (operation.checkout?.outcomes ?? []).map((outcome) => ({
    kind: outcome.kind,
    status: typeof output[outcome.status_field] === 'string' ? output[outcome.status_field] as string : 'not reported',
    ...(outcome.reference_field && typeof output[outcome.reference_field] === 'string' ? { reference: output[outcome.reference_field] as string } : {}),
  }))
}

export function checkoutIsConfirmed(receipt: OperationReceipt, operation: ApplicationCatalogOperation): boolean {
  if (receipt.status !== 'completed' || !operation.checkout?.outcomes.length) return false
  const terminal = operation.checkout.outcomes.filter((outcome) => outcome.kind !== 'payment_initiated')
  if (terminal.length === 0) return false
  const output = record('output' in receipt ? receipt.output : undefined)
  return terminal.every((outcome) => output[outcome.status_field] === outcome.success_value)
}

export function checkoutCartItems(items: CheckoutLine[], schemaValue: unknown): Array<Record<string, unknown>> {
  const itemSchema = record(record(schemaValue).items)
  const itemProperties = record(itemSchema.properties)
  const propertyNames = Object.keys(itemProperties)
  const required = Array.isArray(itemSchema.required) ? itemSchema.required.filter((value): value is string => typeof value === 'string') : []
  if (itemSchema.type === 'object' && itemSchema.additionalProperties === false && propertyNames.length === 0) {
    throw new Error('The checkout contract does not publish line item field mappings.')
  }
  return items.map((item) => {
    const projected: Record<string, unknown> = {}
    const names = propertyNames.length ? propertyNames : Object.keys(item).filter((key) => !key.startsWith('_'))
    for (const name of names) {
      if (!Object.prototype.hasOwnProperty.call(item, name)) continue
      projected[name] = schemaValueFor(item[name], record(itemProperties[name]).type)
    }
    const missing = required.filter((field) => !Object.prototype.hasOwnProperty.call(projected, field))
    if (missing.length) throw new Error(`Cart items are missing fields required by the checkout contract: ${missing.join(', ')}.`)
    return projected
  })
}

function schemaValueFor(value: unknown, expectedType: unknown): unknown {
  if ((expectedType === 'string' || expectedType === 'number' || expectedType === 'integer') && (typeof value === 'number' || (typeof value === 'string' && expectedType !== 'string' && /^-?\d+(\.\d+)?$/.test(value)))) {
    const decimal = decimalText(value)
    if (expectedType === 'string') return decimal
    const numeric = Number(decimal)
    if (!Number.isFinite(numeric) || (expectedType === 'integer' && !Number.isInteger(numeric))) throw new Error('A cart value cannot be represented by the checkout input schema.')
    return numeric
  }
  return value
}

function decodeScopedBusinessRef(raw: string, scope: BusinessScope): BusinessRef {
  let value: unknown
  try {
    value = JSON.parse(raw.startsWith('literal:') ? raw.slice('literal:'.length) : raw)
  } catch {
    throw new Error('Checkout reference bindings must contain a complete BusinessRef JSON value.')
  }
  const reference = decodeContract<BusinessRef>('BusinessRef', value)
  if (reference.scope.tenant_id !== scope.tenant_id || reference.scope.kind !== scope.kind ||
    (scope.kind === 'legal_entity' && (reference.scope.kind !== 'legal_entity' || reference.scope.legal_entity_id !== scope.legal_entity_id))) {
    throw new Error('Checkout reference scope does not match the active business scope.')
  }
  return reference
}

function decimalParts(value: number | string): { value: bigint; scale: number } {
  if (!Number.isFinite(Number(value))) throw new Error('Cart prices and quantities must be finite numbers.')
  const text = decimalText(value)
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text)
  if (!match) throw new Error('Cart prices and quantities must be decimal numbers.')
  const fraction = match[3] ?? ''
  const integer = BigInt(`${match[1]}${match[2]}${fraction}`)
  return { value: integer, scale: fraction.length }
}

function decimalText(value: number | string): string {
  const source = String(value)
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(source)
  if (!match) throw new Error('Cart prices and quantities must be decimal numbers.')
  const fraction = match[3] ?? ''
  const exponent = Number(match[4] ?? 0)
  let digits = `${match[2]}${fraction}`
  let scale = fraction.length - exponent
  if (scale < 0) {
    digits += '0'.repeat(-scale)
    scale = 0
  }
  digits = digits.replace(/^0+(?=\d)/, '')
  const sign = match[1]
  if (scale === 0) return `${sign}${digits}`
  const padded = digits.padStart(scale + 1, '0')
  return `${sign}${padded.slice(0, -scale)}.${padded.slice(-scale)}`
}

function multiplyDecimals(left: { value: bigint; scale: number }, right: { value: bigint; scale: number }) {
  return { value: left.value * right.value, scale: left.scale + right.scale }
}

function formatDecimal(value: bigint, scale: number): string {
  const negative = value < 0n
  let digits = (negative ? -value : value).toString().padStart(scale + 1, '0')
  if (scale > 0) {
    const integer = digits.slice(0, -scale)
    const fraction = digits.slice(-scale).replace(/0+$/, '')
    digits = fraction ? `${integer}.${fraction}` : integer
  }
  return `${negative ? '-' : ''}${digits}`
}

function record(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : {}
}
