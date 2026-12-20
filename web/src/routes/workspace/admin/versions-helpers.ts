export function getVersionConfirmTitle(type: 'activate' | 'discard' | 'rollback' | 'activateAll' | null): string {
  switch (type) {
    case 'activate': return 'Turn on this draft'
    case 'discard': return 'Remove this draft'
    case 'rollback': return 'Restore an earlier version'
    case 'activateAll': return 'Turn on the latest draft'
    default: return ''
  }
}

export function getVersionConfirmDescription(
  type: 'activate' | 'discard' | 'rollback' | 'activateAll' | null,
  dialogError: string | null,
): string {
  if (dialogError) return dialogError

  switch (type) {
    case 'activate':
      return 'This makes the reviewed changes available in your workspace. Check the impact below before confirming.'
    case 'discard':
      return 'Remove this draft from the pending list. Your current workspace will stay as it is.'
    case 'rollback':
      return 'Restore this earlier setup. It will replace the current one after you review the changes.'
    case 'activateAll':
      return 'Turn on the latest draft, including earlier draft changes that came before it.'
    default:
      return ''
  }
}

export function getVersionConfirmLabel(type: 'activate' | 'discard' | 'rollback' | 'activateAll' | null): string {
  switch (type) {
    case 'discard': return 'Remove draft'
    case 'rollback': return 'Restore'
    default: return 'Turn on'
  }
}

export function getReadableVersionLabel(label: string): string {
  const value = label.trim()
  if (/^Proposal setup-.+ configuration draft$/i.test(value)) return 'Workspace setup draft'
  if (/^Proposal .+ configuration draft$/i.test(value)) return 'Configuration draft'
  return value || 'Workspace change'
}

export function getVersionAuthorLabel(createdBy: string, currentUserName?: string): string {
  return currentUserName && createdBy === currentUserName ? 'You' : 'A workspace member'
}

export function getPreviewImpactSummary(
  changes: Array<unknown> | undefined,
  sectionChanges: Array<{ section?: unknown }> | undefined,
): string {
  const tableCount = changes?.length ?? 0
  const sections = new Set(
    (sectionChanges ?? [])
      .map((change) => typeof change.section === 'string' ? change.section : '')
      .filter(Boolean),
  )
  const sectionCount = sectionChanges?.length ?? 0
  const parts: string[] = []

  if (tableCount > 0) parts.push(`${tableCount} table ${tableCount === 1 ? 'change' : 'changes'}`)
  if (sectionCount > 0) {
    parts.push(`${sectionCount} workspace ${sectionCount === 1 ? 'change' : 'changes'} across ${sections.size} ${sections.size === 1 ? 'area' : 'areas'}`)
  }

  if (parts.length === 0) return 'No configuration changes detected.'
  return parts.join(' and ') + '.'
}
import { humanizeIdentifier } from '@/components/layout/module-navigation'

export function getReadableSectionChangeMessage(change: {
  section?: unknown
  change?: unknown
  name?: unknown
}): string {
  const section = typeof change.section === 'string' ? change.section : ''
  const action = typeof change.change === 'string' ? change.change : 'modified'
  const name = typeof change.name === 'string' ? change.name : ''
  const subject = humanizeIdentifier(name.replaceAll('|', ' '))
  const verb = action === 'added' ? 'added' : action === 'removed' ? 'removed' : 'updated'

  if (section === 'permissions') {
    const [doctype, role] = name.split('|', 2).map((part) => humanizeIdentifier(part || ''))
    return `Access for ${role || 'this role'} on ${doctype || 'this table'} ${verb}.`
  }

  const label = humanizeIdentifier(section.replaceAll('_', ' ').replace(/s$/, ''))
  return `${label || 'Workspace item'} ${subject ? `“${subject}” ` : ''}${verb}.`
}


export function getReadableChangeMessage(change: {
  type?: unknown
  message?: unknown
  doctype?: unknown
  field?: unknown
  old_value?: unknown
  new_value?: unknown
  breaking?: unknown
}): string {
  const table = typeof change.doctype === 'string' && change.doctype ? `“${humanizeIdentifier(change.doctype)}”` : 'this table'
  const column = typeof change.field === 'string' && change.field ? `“${humanizeIdentifier(change.field)}”` : 'this column'
  const oldValue = typeof change.old_value === 'string' ? humanizeIdentifier(change.old_value) : ''
  const newValue = typeof change.new_value === 'string' ? humanizeIdentifier(change.new_value) : ''
  const breaking = change.breaking === true

  switch (change.type) {
    case 'doctype_added': return `Table ${table} added.`
    case 'doctype_removed': return `Table ${table} removed.`
    case 'field_added': return `Column ${column} added to ${table}${breaking ? ' and is required' : ''}.`
    case 'field_removed': return `Column ${column} removed from ${table}.`
    case 'field_type_changed': return `Column ${column} in ${table} changed from ${oldValue || 'its previous type'} to ${newValue || 'a new type'}.`
    case 'field_renamed': return `Column renamed from “${oldValue || 'previous name'}” to “${newValue || 'new name'}”.`
    case 'field_required_changed': {
      const message = typeof change.message === 'string' ? change.message : ''
      return /no longer required/i.test(message)
        ? `Column ${column} in ${table} is optional now.`
        : `Column ${column} in ${table} is required${breaking ? '; existing rows may need a value' : ''}.`
    }
    case 'constraint_added': return `A ${newValue || 'validation'} rule was added to ${column} in ${table}.`
    case 'constraint_removed': return `A ${oldValue || 'validation'} rule was removed from ${column} in ${table}.`
    default: return typeof change.message === 'string' ? change.message : 'A workspace change was made.'
  }
}
