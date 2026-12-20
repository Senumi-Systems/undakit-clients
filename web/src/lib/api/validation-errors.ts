// A refused record save lists one entry per problem in error.details.fields.
// An entry with a field belongs to that field; an entry whose doctype is a child
// table's record type belongs to that table; anything else is a whole-record rule.

export const VALIDATION_FALLBACK = 'Please fix the highlighted fields and try again.'

export interface ValidationEntry {
  doctype?: string
  field?: string
  message: string
}

export interface MappableField {
  fieldname: string
  fieldtype: string
  options?: string
}

export interface MappedValidation {
  /** Messages keyed by the form field they belong to: a parent field, or a child table's field name. */
  fieldErrors: Record<string, string>
  /** Messages that belong to no single field, shown in the form's summary. */
  recordMessages: string[]
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

export function parseValidationEntries(details: Record<string, unknown> | undefined): ValidationEntry[] {
  const entries: unknown = details?.fields
  if (!Array.isArray(entries)) return []
  return entries.flatMap((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null) return []
    const record = entry as Record<string, unknown>
    return [{ doctype: text(record.doctype), field: text(record.field), message: text(record.message) ?? VALIDATION_FALLBACK }]
  })
}

export function mapValidationEntries(entries: ValidationEntry[], doctype: string, fields: MappableField[]): MappedValidation {
  const fieldNames = new Set(fields.map((field) => field.fieldname))
  const tableByChild = new Map(fields.flatMap((field) => field.fieldtype === 'Table' && field.options ? [[field.options, field.fieldname] as const] : []))
  const byField = new Map<string, string[]>()
  const recordMessages: string[] = []
  const add = (key: string, message: string) => byField.set(key, [...(byField.get(key) ?? []), message])
  for (const entry of entries) {
    if (entry.field && fieldNames.has(entry.field) && (!entry.doctype || entry.doctype === doctype)) {
      add(entry.field, entry.message)
      continue
    }
    const table = entry.doctype ? tableByChild.get(entry.doctype) : undefined
    if (table) {
      add(table, entry.message)
      continue
    }
    recordMessages.push(entry.message)
  }
  const fieldErrors = Object.fromEntries([...byField].map(([key, messages]) => [key, [...new Set(messages)].join(' ')]))
  return { fieldErrors, recordMessages }
}

// The summary a refused save shows: the standard line, then the whole-record messages.
export function validationSummary(recordMessages: string[]): string {
  return [VALIDATION_FALLBACK, ...recordMessages].join(' ')
}

// The message a refused save leads with: the first validation entry, else the failure's own message.
/** A refusal that names no field: nothing is highlighted, so don't point at fields. */
export const NOT_SAVED_MESSAGE = 'This change couldn’t be saved. Check the details and try again.'

export function firstFailureMessage(failure: { message: string; fields?: ValidationEntry[] }): string {
  const first = failure.fields?.[0]?.message
  if (first) return first
  return failure.message === VALIDATION_FALLBACK ? NOT_SAVED_MESSAGE : failure.message
}
