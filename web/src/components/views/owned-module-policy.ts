import type { DocType } from '@/types/undakit'

type OwnershipFields = { name?: string } & Pick<DocType, 'module_owner_id' | 'module_access' | 'module_ownership_mode'>

export type RecordAccess =
  | { kind: 'generic' }
  | { kind: 'published'; ownerModuleId: string }

// The single Studio rule for module ownership: owner-controlled records are read
// through published queries and changed through published operations; only
// unowned records and published CRUD resources use the generic record API.
export function recordAccessFor(doctype: OwnershipFields): RecordAccess {
  const owner = doctype.module_owner_id
  if (!owner) return { kind: 'generic' }
  if (doctype.module_access === 'published' && doctype.module_ownership_mode !== 'commands_only') return { kind: 'generic' }
  return { kind: 'published', ownerModuleId: owner }
}

export function isOwnerControlledDocType(doctype: OwnershipFields): boolean {
  return recordAccessFor(doctype).kind === 'published'
}
