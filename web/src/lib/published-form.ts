import type { ReferenceRule } from '@/generated/engine-v2'
import type { Field, FieldType } from '@/types/undakit'
import { formatCurrency } from '@/lib/site-settings'
import { formatDisplayDate } from '@/lib/formatters'
import { isFractionalDecimal, isMoneyField } from '@/lib/query-values'

// Published operations and queries describe their input with JSON Schema. Studio
// renders those inputs with the same field components as DocType forms, so
// this module maps a schema onto DocType fields and back.

type JSONSchema = {
  type?: string | string[]
  title?: string
  description?: string
  format?: string
  enum?: unknown[]
  items?: JSONSchema
  properties?: Record<string, JSONSchema>
  required?: string[]
  default?: unknown
  readOnly?: boolean
  maxLength?: number
  'x-undakit-reference'?: ReferenceRule
}

export function makeField(fieldname: string, fieldtype: FieldType, extra: Partial<Field> = {}): Field {
  return {
    fieldname, fieldtype, label: humanize(fieldname), options: '', reqd: false, unique: false, default: '',
    hidden: false, read_only: false, bold: false, in_list_view: true, in_standard_filter: false, search_index: false,
    description: '', depends_on: '', mandatory_depends_on: '', constraints: null, renamed_from: '',
    ...extra,
  }
}

export function humanize(value: string): string {
  return value.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().replace(/^\w/, (letter) => letter.toUpperCase()).replace(/\b(id|Id)\b/g, 'ID')
}

function primaryType(schema: JSONSchema): string {
  if (Array.isArray(schema.type)) return schema.type.find((type) => type !== 'null') ?? 'string'
  return schema.type ?? (schema.properties ? 'object' : 'string')
}

export function isObjectSchema(value: unknown): value is JSONSchema & { properties: Record<string, JSONSchema> } {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && typeof (value as JSONSchema).properties === 'object' && (value as JSONSchema).properties !== null
}

function fieldFor(name: string, schema: JSONSchema, required: boolean): Field {
  const base: Partial<Field> = {
    label: schema.title || humanize(name),
    description: schema.description ?? '',
    reqd: required,
    read_only: schema.readOnly === true,
    default: schema.default == null || typeof schema.default === 'object' ? '' : String(schema.default),
  }
  const type = primaryType(schema)
  if (schema['x-undakit-reference']) return makeField(name, 'Link', { ...base, options: schema['x-undakit-reference'].resource_type, reference_rule: schema['x-undakit-reference'] })
  if (Array.isArray(schema.enum) && schema.enum.length > 0) return makeField(name, 'Select', { ...base, options: schema.enum.map(String).join('\n') })
  switch (type) {
    case 'boolean':
      return makeField(name, 'Check', base)
    case 'integer':
      return makeField(name, 'Int', base)
    case 'number':
      return makeField(name, schema.format === 'currency' || isMoneyField(name) ? 'Currency' : 'Float', base)
    case 'array':
      if (schema.items && isObjectSchema(schema.items)) {
        return makeField(name, 'Table', { ...base, in_list_view: false, child_fields: schemaToFields(schema.items) })
      }
      return makeField(name, 'JSON', { ...base, in_list_view: false })
    case 'object':
      return makeField(name, 'JSON', { ...base, in_list_view: false })
    default:
      if (schema.format === 'date') return makeField(name, 'Date', base)
      if (schema.format === 'date-time') return makeField(name, 'Datetime', base)
      if (schema.format === 'time') return makeField(name, 'Time', base)
      if (schema.format === 'email') return makeField(name, 'Data', { ...base, options: 'Email' })
      if (schema.format === 'textarea' || (schema.maxLength ?? 0) > 280) return makeField(name, 'Text', base)
      return makeField(name, 'Data', base)
  }
}

export function schemaToFields(schema: unknown): Field[] {
  if (!isObjectSchema(schema)) return []
  const required = new Set(schema.required ?? [])
  return Object.entries(schema.properties).map(([name, property]) => fieldFor(name, property ?? {}, required.has(name)))
}

// Columns for a published query: typed from its output row schema when the
// catalog carries one, otherwise inferred from the declared field names.
export function queryColumns(allowedFields: string[], rowSchema: unknown, sampleRow?: Record<string, unknown>): Field[] {
  const typed = new Map(schemaToFields(rowSchema).map((field) => [field.fieldname, field]))
  const names = [...new Set([...allowedFields, ...Object.keys(sampleRow ?? {})])].filter((name) => !name.startsWith('_'))
  return names.slice(0, 24).map((name) => {
    const declared = typed.get(name)
    // An untyped schema property ({}) reads as plain text; the sample value knows better for numbers and dates.
    if (declared && (declared.fieldtype !== 'Data' || !sampleRow)) return declared
    const inferred = inferColumn(name, sampleRow?.[name])
    return declared && !['Currency', 'Float', 'Int', 'Date', 'Datetime'].includes(inferred.fieldtype) ? declared : inferred
  })
}

function inferColumn(name: string, sample: unknown): Field {
  if (typeof sample === 'number') return makeField(name, isMoneyField(name) ? 'Currency' : Number.isInteger(sample) ? 'Int' : 'Float')
  if (isFractionalDecimal(sample)) return makeField(name, isMoneyField(name) ? 'Currency' : 'Float')
  if (typeof sample === 'boolean') return makeField(name, 'Check')
  if (typeof sample === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sample)) return makeField(name, 'Date')
  if (typeof sample === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(sample)) return makeField(name, 'Datetime')
  if (/(^|_)(status|state)$/.test(name)) return makeField(name, 'Select')
  return makeField(name, 'Data')
}

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)
}

function coerce(field: Field, value: unknown): unknown {
  if (isEmpty(value)) return undefined
  switch (field.fieldtype) {
    case 'Int': return Number.parseInt(String(value), 10)
    case 'Float':
    case 'Currency':
    case 'Percent': return Number(value)
    case 'Check': return Boolean(value)
    case 'Table':
      return (value as Array<Record<string, unknown>>).map((row) => formToInput(field.child_fields ?? [], row)).filter((row) => Object.keys(row).length > 0)
    case 'JSON':
      if (typeof value !== 'string') return value
      try { return JSON.parse(value) } catch { return value }
    default: return value
  }
}

export function formToInput(fields: Field[], data: Record<string, unknown>): Record<string, unknown> {
  const input: Record<string, unknown> = {}
  for (const field of fields) {
    const value = coerce(field, data[field.fieldname])
    if (value !== undefined && !(typeof value === 'number' && Number.isNaN(value))) input[field.fieldname] = value
  }
  return input
}

export type InputErrors = { fields: Record<string, string>; rows: Record<string, Record<number, Record<string, string>>> }

export function validateInput(fields: Field[], data: Record<string, unknown>): InputErrors {
  const errors: InputErrors = { fields: {}, rows: {} }
  for (const field of fields) {
    const value = data[field.fieldname]
    if (field.reqd && isEmpty(value)) errors.fields[field.fieldname] = `${field.label} is required`
    else if (['Int', 'Float', 'Currency', 'Percent'].includes(field.fieldtype) && !isEmpty(value) && Number.isNaN(Number(value))) errors.fields[field.fieldname] = `${field.label} must be a number`
    if (field.fieldtype === 'Table' && Array.isArray(value)) {
      value.forEach((row: Record<string, unknown>, index) => {
        const rowErrors = validateInput(field.child_fields ?? [], row).fields
        if (Object.keys(rowErrors).length > 0) {
          errors.rows[field.fieldname] ??= {}
          errors.rows[field.fieldname][index] = rowErrors
        }
      })
    }
  }
  return errors
}

export function hasInputErrors(errors: InputErrors): boolean {
  return Object.keys(errors.fields).length > 0 || Object.keys(errors.rows).length > 0
}

export function displayValue(field: Field, value: unknown, currency = 'KES'): string {
  if (value === null || value === undefined || value === '') return '—'
  switch (field.fieldtype) {
    case 'Currency': return formatCurrency(value, currency)
    case 'Int': return Number(value).toLocaleString()
    case 'Float': return Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })
    case 'Check': return value ? 'Yes' : 'No'
    case 'Date':
    case 'Datetime': return formatDisplayDate(value, field.fieldname) ?? String(value)
    case 'Select': return humanize(String(value))
    default: return typeof value === 'object' ? JSON.stringify(value) : String(value)
  }
}
