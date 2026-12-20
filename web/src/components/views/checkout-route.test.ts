import { describe, expect, it } from 'vitest'
import { checkoutTargetDoctypes, resolveCheckoutRoute } from './checkout-route'
import type { RegisteredComponentConfig } from './registry'
import type { ApplicationCatalog } from '@/generated/engine-v2'
import type { DocType } from '@/types/undakit'

const config = (extra: Partial<RegisteredComponentConfig> = {}): RegisteredComponentConfig => ({
  id: 'pay', type: 'PaymentPanel', region: 'main', position: 0,
  actions: [{ id: 'sale', trigger: 'click', type: 'create_transaction', config: { target_doctype: 'Sale' } }],
  ...extra,
})
const doctype = (extra: Partial<DocType> = {}) => ({ name: 'Sale', ...extra }) as DocType
const catalog = (operations: Array<Record<string, unknown>>) => ({ published_operations: operations }) as unknown as ApplicationCatalog
const checkoutOp = { operation_ref: 'pos.checkout', owner_module_id: 'pos', availability: 'available', checkout: {} }

describe('checkout routing under module ownership', () => {
  it('collects the record types a checkout writes', () => {
    expect(checkoutTargetDoctypes(config({ actions: [
      { id: 'a', trigger: 'click', type: 'create_record', config: { target_doctype: 'Customer' } },
      { id: 'b', trigger: 'click', type: 'create_transaction', config: { target_doctype: 'Sale' } },
      { id: 'c', trigger: 'click', type: 'create_transaction', config: { target_doctype: 'Sale' } },
    ] }))).toEqual(['Customer', 'Sale'])
  })

  it('keeps an explicit published binding', () => {
    expect(resolveCheckoutRoute(config({ bindings: { checkout_operation_ref: 'pos.checkout' } }), [], null)).toEqual({ kind: 'published', operationRef: 'pos.checkout' })
  })

  it('uses the view-action checkout only for unowned records', () => {
    expect(resolveCheckoutRoute(config(), [doctype()], null)).toEqual({ kind: 'view-action' })
  })

  it('routes owner-controlled sales through the owner published checkout', () => {
    const owned = doctype({ module_owner_id: 'pos', module_access: 'published', module_ownership_mode: 'commands_only' })
    expect(resolveCheckoutRoute(config(), [owned], catalog([checkoutOp]))).toEqual({ kind: 'published', operationRef: 'pos.checkout' })
  })

  it('refuses owner-controlled sales when no single published checkout exists', () => {
    const owned = doctype({ module_owner_id: 'pos', module_access: 'private' })
    expect(resolveCheckoutRoute(config(), [owned], catalog([]))).toEqual({ kind: 'unavailable', ownerModuleIds: ['pos'] })
    expect(resolveCheckoutRoute(config(), [owned], catalog([checkoutOp, { ...checkoutOp, operation_ref: 'pos.checkout2' }]))).toEqual({ kind: 'unavailable', ownerModuleIds: ['pos'] })
    expect(resolveCheckoutRoute(config(), [owned], catalog([{ ...checkoutOp, availability: 'unavailable' }]))).toEqual({ kind: 'unavailable', ownerModuleIds: ['pos'] })
  })

  it('waits for record types to load', () => {
    expect(resolveCheckoutRoute(config(), [undefined], null)).toEqual({ kind: 'loading' })
  })
})
