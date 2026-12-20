import type { Field } from '@/types/undakit'

// A saved draft is what a person has typed into the form. It must never carry
// values the server owns: read-only and computed fields (stock level, totals),
// or system fields (version, modified). Those are shown from the live record, so
// a draft saved yesterday cannot put an old stock count back on screen.
export function editableDraftValues(
  fields: readonly (Pick<Field, 'fieldname'> & Partial<Pick<Field, 'read_only' | 'computed'>>)[],
  values: Record<string, any> | null | undefined,
): Record<string, any> {
  if (!values) return {}
  const editable = new Set(fields.filter((field) => !field.read_only && !field.computed).map((field) => field.fieldname))
  return Object.fromEntries(Object.entries(values).filter(([key]) => editable.has(key)))
}

// Only what the person changed from the loaded record is worth keeping as a
// draft. Unchanged fields come from the live record, so an edit made elsewhere
// is not overwritten by a copy saved earlier.
export function changedDraftValues(
  fields: readonly (Pick<Field, 'fieldname'> & Partial<Pick<Field, 'read_only' | 'computed'>>)[],
  values: Record<string, any> | null | undefined,
  original: Record<string, any> | null | undefined,
): Record<string, any> {
  const editable = editableDraftValues(fields, values)
  return Object.fromEntries(Object.entries(editable).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(original?.[key])))
}
