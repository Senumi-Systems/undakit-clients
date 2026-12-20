import { uniqueRoleNames } from '@/lib/api/system'
import type { Permission } from '@/lib/api/system'
import type { DocType } from '@/types/undakit'
import { humanizeIdentifier } from '@/components/layout/module-navigation'
import { isOwnerControlledDocType } from '@/components/views/owned-module-policy'

export const OPS = [
  { key: 'read', label: 'Read' },
  { key: 'write', label: 'Write' },
  { key: 'create', label: 'Create' },
  { key: 'delete', label: 'Delete' },
  { key: 'submit', label: 'Submit' },
  { key: 'cancel', label: 'Cancel' },
  { key: 'amend', label: 'Amend' },
  { key: 'export', label: 'Export' },
  { key: 'import', label: 'Import' },
  { key: 'report', label: 'Report' },
] as const

export type OpKey = (typeof OPS)[number]['key']
type ResourceKind = 'table' | 'operation' | 'query'

export interface ResourceInfo { label: string; kind: ResourceKind; group: string; viaOperations: boolean }
export interface AccessRule extends ResourceInfo { permission: Permission; ops: string[] }
export interface RoleAccess { role: string; ruleCount: number; summary: string; groups: { name: string; rules: AccessRule[] }[] }

const RESOURCE_ID = /^module\.(.+)\.(operation|query)\.([^.]+)$/

// "void_invoice" -> "Void invoice"
const sentenceCase = (id: string) => humanizeIdentifier(id).toLocaleLowerCase().replace(/^./, (c) => c.toLocaleUpperCase())

// Permission rows name either a table or a published operation/query resource id.
export function describeResource(id: string, doctypes: readonly DocType[]): ResourceInfo {
  const published = RESOURCE_ID.exec(id)
  if (published) {
    const [, owner, kind, name] = published
    const module = doctypes.find((d) => d.module_owner_id === owner)?.module
    return { label: sentenceCase(name), kind: kind as ResourceKind, group: module ? humanizeIdentifier(module) : 'Other', viaOperations: false }
  }
  const doctype = doctypes.find((d) => d.name === id)
  return { label: humanizeIdentifier(id), kind: 'table', group: doctype?.module ? humanizeIdentifier(doctype.module) : 'Other', viaOperations: doctype ? isOwnerControlledDocType(doctype) : false }
}

function mergeRules(permissions: readonly Permission[]): Permission[] {
  const merged = new Map<string, Permission>()
  for (const p of permissions) {
    const key = JSON.stringify([p.role, p.doctype])
    const prev = merged.get(key)
    if (!prev) { merged.set(key, { ...p }); continue }
    for (const k of [...OPS.map((o) => o.key), 'if_owner'] as const) prev[k] = prev[k] || p[k]
  }
  return [...merged.values()]
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function summarise(rules: AccessRule[]): string {
  if (rules.length === 0) return 'No access rules yet.'
  const tables = rules.filter((r) => r.kind === 'table')
  const running = rules.length - tables.length
  const view = tables.filter((r) => r.permission.read).length
  const change = tables.filter((r) => r.permission.write || r.permission.create).length
  const remove = tables.filter((r) => r.permission.delete).length
  const parts = [
    view && `view ${count(view, 'table', 'tables')}`,
    change && `change ${change}`,
    remove && `delete ${remove}`,
    running && `run ${count(running, 'operation or query', 'operations and queries')}`,
  ].filter(Boolean)
  if (parts.length === 0) return 'Has rules, but none grant access.'
  const last = parts.pop()
  return `Can ${parts.length ? `${parts.join(', ')} and ${last}` : last}.`
}

const byGroup = (a: string, b: string) => (a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b))

// One entry per role, with its rules merged per resource and grouped by module.
export function buildRoleAccess(roles: readonly { name: string }[], permissions: readonly Permission[], doctypes: readonly DocType[]): RoleAccess[] {
  const rows = mergeRules(permissions)
  const names = uniqueRoleNames(roles)
  for (const row of rows) if (!names.includes(row.role)) names.push(row.role)
  return names.map((role) => {
    const rules: AccessRule[] = rows.filter((p) => p.role === role).map((permission) => {
      const info = describeResource(permission.doctype, doctypes)
      const granted = OPS.filter((op) => permission[op.key]).map((op) => op.label)
      return { ...info, permission, ops: info.kind === 'table' ? granted : granted.slice(0, 1).map(() => 'Run') }
    })
    const groups = [...new Set(rules.map((r) => r.group))].sort(byGroup)
    const order = (a: AccessRule, b: AccessRule) => a.kind.localeCompare(b.kind) || a.label.localeCompare(b.label)
    return { role, ruleCount: rules.length, summary: summarise(rules), groups: groups.map((name) => ({ name, rules: rules.filter((r) => r.group === name).sort(order) })) }
  })
}

// Keeps rules whose label or module contains the query; roles and groups left empty are dropped.
export function filterRoleAccess(access: RoleAccess[], query: string): RoleAccess[] {
  const needle = query.trim().toLocaleLowerCase()
  if (!needle) return access
  return access
    .map((entry) => ({ ...entry, groups: entry.groups.map((g) => ({ ...g, rules: g.rules.filter((r) => `${r.label} ${g.name}`.toLocaleLowerCase().includes(needle)) })).filter((g) => g.rules.length > 0) }))
    .filter((entry) => entry.groups.length > 0)
}
