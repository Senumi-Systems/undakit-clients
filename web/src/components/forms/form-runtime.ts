import type { Constraint, Field } from '@/types/undakit'

export interface FormSectionGroup {
  title: string
  fields: Field[]
}

/** Prefer a record noun for page actions. A title field named "Product Name"
 * should not make the page say "New Product Name" or "Add Product Name". */
export function resolveNewRecordLabel(doctypeLabel: string, titleFieldLabel?: string, titleFieldType?: string): string {
  const entity = doctypeLabel.trim()
  const title = titleFieldLabel?.trim().replace(/\s+/g, ' ')
  // A Link or choice title names another record or a state, never this record's kind.
  if (!title || (titleFieldType && !['Data', 'Text'].includes(titleFieldType))) return entity
  const normalizedEntity = entity.toLocaleLowerCase()
  const normalizedTitle = title.toLocaleLowerCase()
  if (
    normalizedTitle === `${normalizedEntity} name`
    || ['name', 'title', 'reference', 'code', 'number', 'id', 'receipt'].includes(normalizedTitle)
  ) return entity
  return title
}

/**
 * Convert the string defaults from a DocType schema into values the form
 * controls can use. Keeping this in the shared runtime means every new
 * document form starts with the same safe, schema-defined defaults.
 */
function requiredChoiceDefault(field: Field): string | undefined {
  if (!field.reqd) return undefined
  if (field.fieldtype !== 'Select' && !(field.fieldtype === 'Data' && field.options?.includes('\n'))) return undefined
  return (field.options ?? '').split('\n').map((option) => option.trim()).find(Boolean)
}

/**
 * A Date with no configured default starts at today; a Datetime starts at now, rounded to the minute.
 * The person can change it. Other field types have no implicit default.
 */
export function blankDateDefault(field: Field, now: Date = new Date()): string | undefined {
  if (field.default) return undefined
  if (field.fieldtype === 'Date') {
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
  }
  if (field.fieldtype === 'Datetime') {
    const minute = new Date(now)
    minute.setSeconds(0, 0)
    return minute.toISOString()
  }
  return undefined
}

/** Initial values for a blank row (quick-create): only the date defaults, nothing else. */
export function blankDateDefaults(fields: Field[], now: Date = new Date()): Record<string, string> {
  const row: Record<string, string> = {}
  for (const field of fields) {
    const value = blankDateDefault(field, now)
    if (value) row[field.fieldname] = value
  }
  return row
}

export function buildDefaultFormData(fields: Field[]): Record<string, any> {
  const defaults: Record<string, any> = {}

  for (const field of fields) {
    if (field.default === undefined || field.default === null || field.default === '') {
      const today = blankDateDefault(field)
      if (today) {
        defaults[field.fieldname] = today
        continue
      }
      // A required choice has no empty state: it starts on its first option.
      const first = requiredChoiceDefault(field)
      if (first) defaults[field.fieldname] = first
      continue
    }

    if (field.default === 'today' || field.default === '__today__') {
      const now = new Date()
      defaults[field.fieldname] = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
        .map((part) => String(part).padStart(2, '0'))
        .join('-')
      continue
    }

    if (field.fieldtype === 'Datetime' && field.default.toLowerCase() === 'now') {
      defaults[field.fieldname] = new Date().toISOString()
      continue
    }

    switch (field.fieldtype) {
      case 'Check':
        defaults[field.fieldname] = field.default === '1' || field.default.toLowerCase() === 'true'
        break
      case 'Int':
        defaults[field.fieldname] = Number.parseInt(field.default, 10)
        break
      case 'Float':
      case 'Currency':
      case 'Percent': {
        const value = Number.parseFloat(field.default)
        defaults[field.fieldname] = Number.isNaN(value) ? field.default : value
        break
      }
      default:
        defaults[field.fieldname] = field.default
    }
  }

  return defaults
}

export function buildFormSections(fields: Field[], primaryFieldname?: string): FormSectionGroup[] {
  const sections: FormSectionGroup[] = []
  let currentTitle = 'Details'
  let currentFields: Field[] = []

  const pushCurrent = () => {
    if (currentFields.length === 0) return
    const primaryIndex = primaryFieldname ? currentFields.findIndex((field) => field.fieldname === primaryFieldname) : -1
    const orderedFields = primaryIndex > 0
      ? [currentFields[primaryIndex], ...currentFields.slice(0, primaryIndex), ...currentFields.slice(primaryIndex + 1)]
      : currentFields
    sections.push({ title: currentTitle, fields: orderedFields })
    currentFields = []
  }

  for (const field of fields) {
    if (field.fieldtype === 'Section Break' || field.fieldtype === 'Heading') {
      pushCurrent()
      currentTitle = field.label || 'Details'
      continue
    }
    if (field.fieldtype === 'Column Break') {
      continue
    }
    currentFields.push(field)
  }

  pushCurrent()
  return sections
}

export function isFieldVisible(field: Field, formData: Record<string, any>): boolean {
  if (field.hidden) return false
  return evaluateDependency(field.depends_on, formData, true)
}

export function isFieldRequired(field: Field, formData: Record<string, any>): boolean {
  if (field.reqd) return true
  return evaluateDependency(field.mandatory_depends_on, formData, false)
}

export function requiredFieldError(
  field: Field,
  value: unknown,
  formData: Record<string, unknown>,
): string | null {
  if (!isFieldVisible(field, formData) || !isFieldRequired(field, formData)) return null
  const empty = value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)
  return empty ? `${field.label} is required.` : null
}

export function getFieldConstraintHint(
  field: Field,
  value: unknown,
  formData: Record<string, any>,
): string | null {
  if (value == null || value === '') return null
  if (!field.constraints?.length) return null

  for (const constraint of field.constraints) {
    if (!constraintApplies(constraint, formData)) continue
    const message = validateConstraint(constraint, value)
    if (message) return message
  }

  return null
}

function evaluateDependency(
  expression: string | undefined,
  formData: Record<string, any>,
  fallback: boolean,
): boolean {
  if (!expression) return fallback

  const tokens = expression
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean)

  if (tokens.length === 0) return fallback

  return tokens.every((token) => evaluateToken(token, formData))
}

function evaluateToken(token: string, formData: Record<string, any>): boolean {
  let expr = token
  if (expr.startsWith('eval:')) expr = expr.slice(5).trim()
  if (expr.startsWith('doc.')) expr = expr.slice(4)

  if (expr.startsWith('!')) {
    return !truthy(formData[expr.slice(1)])
  }

  const comparators = ['==', '!=', '>=', '<=', '>', '<']
  for (const comparator of comparators) {
    const index = expr.indexOf(comparator)
    if (index === -1) continue
    const left = expr.slice(0, index).trim().replace(/^doc\./, '')
    const right = expr.slice(index + comparator.length).trim()
    return compare(formData[left], parseLiteral(right), comparator)
  }

  return truthy(formData[expr])
}

function compare(left: unknown, right: unknown, comparator: string): boolean {
  switch (comparator) {
    case '==':
      return left == right
    case '!=':
      return left != right
    case '>':
      return Number(left) > Number(right)
    case '<':
      return Number(left) < Number(right)
    case '>=':
      return Number(left) >= Number(right)
    case '<=':
      return Number(left) <= Number(right)
    default:
      return false
  }
}

function parseLiteral(raw: string): unknown {
  const trimmed = raw.replace(/^['"]|['"]$/g, '')
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  if (trimmed === 'null') return null
  const numeric = Number(trimmed)
  return Number.isNaN(numeric) ? trimmed : numeric
}

function truthy(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0
  return !!value
}

function constraintApplies(constraint: Constraint, formData: Record<string, any>): boolean {
  if (!constraint.condition) return true
  return evaluateToken(constraint.condition.trim(), formData)
}

function validateConstraint(constraint: Constraint, value: unknown): string | null {
  const type = constraint.type.toLowerCase()
  const text = String(value)
  const numberValue = Number(value)

  switch (type) {
    case 'min':
      if (!Number.isNaN(numberValue) && numberValue < Number(constraint.value)) return constraint.message
      return null
    case 'max':
      if (!Number.isNaN(numberValue) && numberValue > Number(constraint.value)) return constraint.message
      return null
    case 'min_length':
      if (text.length < Number(constraint.value)) return constraint.message
      return null
    case 'max_length':
      if (text.length > Number(constraint.value)) return constraint.message
      return null
    case 'regex':
    case 'pattern': {
      const pattern = constraint.pattern || String(constraint.value || '')
      if (!pattern) return null
      return new RegExp(pattern).test(text) ? null : constraint.message
    }
    case 'one_of': {
      const values = constraint.values || (Array.isArray(constraint.value) ? constraint.value : [constraint.value])
      return values.includes(value as never) ? null : constraint.message
    }
    case 'not_one_of': {
      const values = constraint.values || (Array.isArray(constraint.value) ? constraint.value : [constraint.value])
      return values.includes(value as never) ? constraint.message : null
    }
    default:
      return null
  }
}

/** A field that holds a currency code, declared in metadata as Link -> Currency. */
export function isCurrencyCodeField(field: Field): boolean {
  return field.fieldtype === 'Link' && field.options === 'Currency'
}

/**
 * Fill empty currency-code fields with the tenant currency. Returns the same
 * object when nothing changes so callers can skip a state update.
 */
export function applyTenantCurrencyDefaults<T extends Record<string, unknown>>(fields: Field[], data: T, currency?: string | null): T {
  if (!currency) return data
  let next: T | null = null
  for (const field of fields) {
    if (!isCurrencyCodeField(field)) continue
    const current = data[field.fieldname]
    if (current !== undefined && current !== null && current !== '') continue
    next = next ?? { ...data }
    ;(next as Record<string, unknown>)[field.fieldname] = currency
  }
  return next ?? data
}
