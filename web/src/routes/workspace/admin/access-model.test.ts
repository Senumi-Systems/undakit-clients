import { describe, expect, it } from 'vitest'
import { buildRoleAccess, describeResource, filterRoleAccess } from './access-model'
import type { Permission } from '@/lib/api/system'
import type { DocType } from '@/types/undakit'

const none = { read: false, write: false, create: false, delete: false, submit: false, cancel: false, amend: false, export: false, import: false, report: false, if_owner: false }
const rule = (role: string, doctype: string, on: Partial<Permission> = {}): Permission => ({ ...none, role, doctype, ...on })
const dt = (name: string, extra: Partial<DocType> = {}) => ({ name, module: 'Sales', ...extra }) as DocType

describe('describeResource', () => {
  it('turns operation and query ids into readable labels', () => {
    expect(describeResource('module.billing.core.operation.void_invoice', [])).toMatchObject({ label: 'Void invoice', kind: 'operation' })
    expect(describeResource('module.billing.core.query.open_items', [])).toMatchObject({ label: 'Open items', kind: 'query' })
  })
  it('groups an operation under the module that owns it', () => {
    const owner = dt('Invoice', { module: 'Billing', module_owner_id: 'billing.core' })
    expect(describeResource('module.billing.core.operation.void_invoice', [owner]).group).toBe('Billing')
  })
  it('marks owner-controlled tables as changed through operations', () => {
    const owned = dt('Invoice', { module: 'Billing', module_owner_id: 'billing.core', module_access: 'published', module_ownership_mode: 'commands_only' })
    expect(describeResource('Invoice', [owned])).toMatchObject({ label: 'Invoice', kind: 'table', group: 'Billing', viaOperations: true })
    expect(describeResource('Note', [dt('Note')])).toMatchObject({ viaOperations: false })
  })
  it('puts unknown tables in a catch-all group', () => {
    expect(describeResource('Ghost Table', []).group).toBe('Other')
  })
})

describe('buildRoleAccess', () => {
  const doctypes = [dt('Item'), dt('Note')]
  it('returns one entry per role however many rules reference it', () => {
    const rules = [rule('Owner', 'Item', { read: true }), rule('Owner', 'Note', { read: true }), rule('Cashier', 'Item', { read: true })]
    const access = buildRoleAccess([{ name: 'Owner' }, { name: 'Cashier' }, { name: 'Owner' }], rules, doctypes)
    expect(access.map((a) => a.role)).toEqual(['Owner', 'Cashier'])
    expect(access[0].ruleCount).toBe(2)
  })
  it('merges repeated rows for the same role and table', () => {
    const rules = [rule('Owner', 'Item', { read: true }), rule('Owner', 'Item', { write: true })]
    const [owner] = buildRoleAccess([{ name: 'Owner' }], rules, doctypes)
    expect(owner.ruleCount).toBe(1)
    expect(owner.groups[0].rules[0].ops).toEqual(['Read', 'Write'])
  })
  it('shows a role that has rules but is missing from the role list, once', () => {
    const access = buildRoleAccess([], [rule('Legacy', 'Item', { read: true }), rule('Legacy', 'Note', { read: true })], doctypes)
    expect(access.map((a) => a.role)).toEqual(['Legacy'])
  })
  it('groups rules by module with the group heading shown once', () => {
    const rules = [rule('Owner', 'Item', { read: true }), rule('Owner', 'Note', { read: true })]
    expect(buildRoleAccess([{ name: 'Owner' }], rules, doctypes)[0].groups.map((g) => g.name)).toEqual(['Sales'])
  })
  it('summarises a role in plain language', () => {
    const rules = [
      rule('Owner', 'Item', { read: true, write: true }),
      rule('Owner', 'Note', { read: true, delete: true }),
      rule('Owner', 'module.billing.core.operation.void_invoice', { write: true }),
    ]
    const [owner] = buildRoleAccess([{ name: 'Owner' }], rules, doctypes)
    expect(owner.summary).toBe('Can view 2 tables, change 1, delete 1 and run 1 operation or query.')
  })
  it('describes a role without rules', () => {
    expect(buildRoleAccess([{ name: 'Guest' }], [], doctypes)[0].summary).toBe('No access rules yet.')
  })
})

describe('filterRoleAccess', () => {
  const access = buildRoleAccess(
    [{ name: 'Owner' }, { name: 'Cashier' }],
    [rule('Owner', 'Item', { read: true }), rule('Owner', 'module.billing.core.operation.void_invoice', { write: true }), rule('Cashier', 'Note', { read: true })],
    [dt('Item'), dt('Note', { module: 'Billing' }), dt('Invoice', { module: 'Billing', module_owner_id: 'billing.core' })],
  )
  it('keeps everything for an empty query', () => expect(filterRoleAccess(access, '  ')).toEqual(access))
  it('matches rule labels and drops roles and groups without a match', () => {
    const found = filterRoleAccess(access, 'void')
    expect(found.map((r) => r.role)).toEqual(['Owner'])
    expect(found[0].groups.flatMap((g) => g.rules.map((r) => r.label))).toEqual(['Void invoice'])
  })
  it('matches the module name', () => {
    expect(filterRoleAccess(access, 'billing').map((r) => r.role)).toEqual(['Owner', 'Cashier'])
  })
  it('returns nothing when nothing matches', () => expect(filterRoleAccess(access, 'zzz')).toEqual([]))
})
