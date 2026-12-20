import { describe, expect, it } from 'vitest'
import type { ApplicationCatalog, ApplicationCatalogOperation, OperationReceipt } from '@/generated/engine-v2'
import { checkoutInput, checkoutIsConfirmed, checkoutOutcomeStates, exactCartTotal, saleNumberField } from './checkout'

const scope = { tenant_id: 'tenant-a', kind: 'legal_entity' as const, legal_entity_id: 'entity-a' }
const operation: ApplicationCatalogOperation = {
  operation_ref: 'sales.orders~sales.checkout~submit',
  owner_module_id: 'sales.orders',
  capability: 'sales.checkout',
  operation: 'submit',
  input_schema: { id: 'sales.checkout.input', version: 1 },
  output_schema: { id: 'sales.checkout.output', version: 1 },
  availability: 'available',
  permissions: [],
  presentation: { title: 'Checkout' },
  checkout: {
    input: { cart_items: 'lines', requested_total: 'requested_total', currency: 'currency', payment_method: 'tender', customer_phone: 'phone', customer_ref: 'customer' },
    outcomes: [
      { kind: 'payment_settled', status_field: 'payment_status', success_value: 'settled' },
      { kind: 'invoice_issued', status_field: 'invoice_status', success_value: 'issued', reference_field: 'invoice_ref' },
      { kind: 'fulfillment_completed', status_field: 'delivery_status', success_value: 'delivered' },
    ],
  },
}

function catalog(schema: unknown): ApplicationCatalog {
  return { revision: 1, business_scope: scope, modules: [], published_queries: [], published_projections: [], published_operations: [operation], schemas: [{ ref: operation.input_schema, schema }], allowed_entity_choices: [], blockers: [] }
}

describe('published checkout mapping', () => {
  it('keeps money exact and projects only the input schema line fields', () => {
    expect(exactCartTotal([{ quantity: 1, rate: 0.1 }, { quantity: 2, rate: 0.1 }])).toBe('0.3')
    expect(exactCartTotal([{ quantity: 3, rate: '9007199254740993.10' }, { quantity: 1, rate: '0.05' }])).toBe('27021597764222979.35')
    const input = checkoutInput(catalog({
      type: 'object',
      properties: {
        lines: { type: 'array', items: { type: 'object', properties: { product: { type: 'string' }, quantity: { type: 'number' }, rate: { type: 'string' } }, required: ['product', 'quantity', 'rate'], additionalProperties: false } },
        requested_total: { type: 'string' }, currency: { type: 'string' }, tender: { type: 'string' }, phone: { type: 'string' }, customer: { type: 'object' },
      },
      required: ['lines', 'requested_total', 'currency', 'tender', 'customer'],
    }), operation, [{ product: 'PROD-1', product_name: 'Tea', quantity: 3, rate: 0.1, amount: 0.30000000000000004 }], 'KES', 'cash', {
      customer_ref: JSON.stringify({ provider_id: 'erp-a', resource_type: 'customer', id: 'C-1', scope }),
    }, '')

    expect(input).toMatchObject({
      lines: [{ product: 'PROD-1', quantity: 3, rate: '0.1' }],
      requested_total: '0.3', currency: 'KES', tender: 'cash',
      customer: { provider_id: 'erp-a', resource_type: 'customer', id: 'C-1', scope },
    })
    expect((input.lines as Array<Record<string, unknown>>)[0]).not.toHaveProperty('amount')
  })

  it('rejects missing owner-mapped required inputs and references from another entity', () => {
    const strictCatalog = catalog({ type: 'object', properties: { lines: { type: 'array', items: {} }, requested_total: { type: 'string' }, currency: { type: 'string' }, tender: { type: 'string' }, phone: { type: 'string' }, customer: { type: 'object' }, order_source: { type: 'string' } }, required: ['lines', 'requested_total', 'currency', 'tender', 'customer', 'order_source'] })
    expect(() => checkoutInput(strictCatalog, operation, [{ quantity: 1, rate: 3 }], 'KES', 'cash', {
      customer_ref: JSON.stringify({ provider_id: 'erp-a', resource_type: 'customer', id: 'C-1', scope }),
    }, ''))
      .toThrow('does not map required input fields: order_source')
    expect(() => checkoutInput(catalog({ type: 'object', properties: { lines: { type: 'array', items: {} }, requested_total: { type: 'string' }, currency: { type: 'string' }, tender: { type: 'string' }, phone: { type: 'string' }, customer: { type: 'object' } } }), operation, [{ quantity: 1, rate: 3 }], 'KES', 'cash', {
      customer_ref: JSON.stringify({ provider_id: 'erp-a', resource_type: 'customer', id: 'C-1', scope: { ...scope, legal_entity_id: 'entity-b' } }),
    }, ''))
      .toThrow('does not match the active business scope')
  })

  it('does not equate operation completion with payment, invoice, and delivery completion', () => {
    const receipt: OperationReceipt = {
      execution_id: 'exec-1', operation_ref: operation.operation_ref, business_scope: scope,
      status: 'completed', output_schema: operation.output_schema,
      output: { payment_status: 'settled', invoice_status: 'issued', invoice_ref: 'INV-1', delivery_status: 'packing' }, revision: '2',
    }
    expect(checkoutOutcomeStates(receipt, operation)).toEqual([
      { kind: 'payment_settled', status: 'settled' },
      { kind: 'invoice_issued', status: 'issued', reference: 'INV-1' },
      { kind: 'fulfillment_completed', status: 'packing' },
    ])
    expect(checkoutIsConfirmed(receipt, operation)).toBe(false)
    expect(checkoutIsConfirmed({ ...receipt, output: { payment_status: 'settled', invoice_status: 'issued', delivery_status: 'delivered' } }, operation)).toBe(true)
  })
})

describe('sale number on the checkout input', () => {
  it.each([
    ['takes it when the schema has a string sale_number', { sale_number: { type: 'string' } }, 'SALE-2026-00007', { sale_number: 'SALE-2026-00007' }],
    ['omits it when the schema has no sale_number', { total: { type: 'string' } }, 'SALE-2026-00007', {}],
    ['omits it when the sale has no number yet', { sale_number: { type: 'string' } }, '', {}],
  ])('%s', (_label, properties, saleNumber, expected) => {
    expect(saleNumberField(properties, saleNumber)).toEqual(expected)
  })

  it('refuses a sale_number the schema types as anything but a string', () => {
    expect(() => saleNumberField({ sale_number: { type: 'number' } }, 'SALE-2026-00007')).toThrow(/sale_number/)
  })
})
