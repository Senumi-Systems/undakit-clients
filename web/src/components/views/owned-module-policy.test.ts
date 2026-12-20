import { describe, expect, it } from 'vitest'
import { isOwnerControlledDocType, recordAccessFor } from './owned-module-policy'
import type { DocType } from '@/types/undakit'

const base = { name: 'Invoice', module: 'ERP', is_submittable: false, is_child_table: false, is_single: false, track_changes: false, title_field: '', search_fields: '', sort_field: '', sort_order: '', description: '', fields: [] } satisfies DocType

describe('owner-controlled DocType routing', () => {
  it('keeps unowned supporting records on explicitly permitted CRUD routes', () => {
    expect(isOwnerControlledDocType(base)).toBe(false)
    expect(isOwnerControlledDocType({ ...base, module_owner_id: 'sales.orders', module_access: 'published', module_ownership_mode: 'crud' })).toBe(false)
  })

  it('routes private or commands-only module records away from generic CRUD', () => {
    expect(isOwnerControlledDocType({ ...base, module_owner_id: 'sales.orders', module_access: 'private', module_ownership_mode: 'crud' })).toBe(true)
    expect(isOwnerControlledDocType({ ...base, module_owner_id: 'sales.orders', module_access: 'published', module_ownership_mode: 'commands_only' })).toBe(true)
  })
})

describe('record access source', () => {
  it('names the owning module for published-contract records', () => {
    expect(recordAccessFor({ module_owner_id: 'accounting', module_access: 'published', module_ownership_mode: 'commands_only' })).toEqual({ kind: 'published', ownerModuleId: 'accounting' })
    expect(recordAccessFor({})).toEqual({ kind: 'generic' })
  })
})
