import { fetchList } from '@/lib/api/resources'
import type { ServerFilter } from '@/lib/list-filters'

export interface IdentitySources {
  fields: Record<string, unknown>
  bindings: Record<string, string>
  actor: string
  /** The fields that identify the record, when the action names them; otherwise every resolvable field. */
  matchFields?: string[]
}

// Field values of a create_record prerequisite that identify an existing record:
// literal strings, bound values and the acting user. Generated, timestamp and
// input values never identify one, so they are skipped. A match_fields list
// narrows the identity to those fields.
export function identifyingFilters({ fields, bindings, actor, matchFields }: IdentitySources): ServerFilter[] {
  const filters: ServerFilter[] = []
  for (const [field, value] of Object.entries(fields)) {
    if (matchFields && !matchFields.includes(field)) continue
    if (typeof value !== 'string' || value === '') continue
    const resolved = identityValue(value, bindings, actor)
    if (resolved) filters.push([field, '=', resolved])
  }
  return filters
}

function identityValue(value: string, bindings: Record<string, string>, actor: string): string {
  if (value === '$actor') return actor
  if (value.startsWith('$binding.')) return bindings[value.slice('$binding.'.length)] ?? ''
  if (value.startsWith('$')) return ''
  return value
}

// findExistingRecord returns the name of the most recently created record of
// doctype that matches the filters, or '' when none does.
export async function findExistingRecord(doctype: string, filters: ServerFilter[]): Promise<string> {
  const { data } = await fetchList(doctype, { limit: 1, order_by: 'creation DESC', filters: JSON.stringify(filters) })
  return data[0]?.name ?? ''
}
