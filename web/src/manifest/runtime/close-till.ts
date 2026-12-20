import type { ApplicationCatalog, ApplicationCatalogOperation, ApplicationCatalogQuery } from '@/generated/engine-v2'
import { UndakitApiError } from '@/lib/api/client'

type Row = Record<string, unknown>

/** Operation identifier the Engine publishes (undakit #394) for closing the till and its shift in one transaction. */
const TILL_AND_SHIFT_CLOSE = 'close_session'
/** Published query that breaks the expected cash down: opening float, sales, refunds, pay-outs (pos config). */
const EXPECTED_CASH_QUERY = 'expected_cash'
/** Optional close inputs for the difference step. Each is sent only when the operation schema declares it. */
export const DIFFERENCE_INPUTS = ['difference_reason', 'difference_note', 'left_in_drawer', 'closing_counts'] as const
/** One denomination line of a note and coin count (the Engine's Till Count Line). */
export interface CountLine {
  denomination: number
  quantity: number
}
/** Over this amount either way, the Engine needs a reason (the board's rule; the Engine enforces the same threshold). */
export const REASON_OVER = 100

export interface CloseTillPlan {
  operation: ApplicationCatalogOperation
  /** The one keypad input; its schema type decides number or exact decimal string. */
  countField: string
  countType?: string
  /** Operation inputs read from the session row (the shift to close). */
  fields: string[]
  /** Optional difference inputs the schema declares, mapped to their schema type ('' when untyped). */
  difference: Record<string, string>
  /** Options of difference_reason, from the schema enum, in schema order. */
  reasons: string[]
  /** The one other matching operation, used only when the shift was already closed; it closes the till alone. */
  fallback?: ApplicationCatalogOperation
  /** Published queries that may return the closed row with its server variance, in catalog order. */
  closed: ApplicationCatalogQuery[]
  /** The published expected_cash query: the till's expected-cash breakdown, when the pack has it. */
  expected?: ApplicationCatalogQuery
  /** The published X-report query: sales by status for the open session, found by owner and its fields. */
  sales?: ApplicationCatalogQuery
}

/** What the cashier typed on the difference step. Empty strings mean not entered. */
export interface DifferenceEntry {
  reason: string
  note: string
  left: string
  /** Note and coin lines; sent as closing_counts only when the schema declares it and lines are given. */
  counts?: CountLine[]
}

const isRecord = (value: unknown): value is Row => value !== null && typeof value === 'object' && !Array.isArray(value)
const isDifferenceInput = (field: string) => (DIFFERENCE_INPUTS as readonly string[]).includes(field)
const typeName = (property: unknown) => (isRecord(property) && typeof property.type === 'string' ? property.type : '')

/** The engine's refusal for a till whose shift is already closed. */
export const shiftAlreadyClosed = (message: string | undefined) => /shift is already closed/i.test(message ?? '')

/**
 * The Engine's refusal text: each validation detail's message, joined, else the error's own message. The Engine puts
 * the reason (for example "Pick a reason before closing.") in `details`, not in the top-level message.
 */
export function refusalText(error: { message?: string; details?: unknown } | undefined, fallback = ''): string {
  const details = Array.isArray(error?.details) ? error.details : []
  const messages = details.flatMap((detail) => (isRecord(detail) && typeof detail.message === 'string' ? [detail.message] : []))
  return messages.join(' ') || error?.message || fallback
}

/**
 * Finds the closing operation by the session query's owner module and operation inputs: it takes at least one
 * session row field, exactly one scalar that is not a known difference input (the count), and any of the difference
 * inputs the schema declares. Of two matches, the one the Engine publishes as the till-and-shift close
 * (`TILL_AND_SHIFT_CLOSE`) is used and the other is the fallback. Anything else ambiguous returns a plain `problem`.
 */
export function closeTillPlan(catalog: ApplicationCatalog, session: ApplicationCatalogQuery): CloseTillPlan | { problem: string } {
  const problem = { problem: 'Closing a till is not set up for this register yet.' }
  const rowFields = new Set(session.allowed_fields)
  const properties = (operation: ApplicationCatalogOperation): Row => {
    const document = catalog.schemas.find((entry) => entry.ref.id === operation.input_schema.id && entry.ref.version === operation.input_schema.version)
    return isRecord(document?.schema) && isRecord(document.schema.properties) ? document.schema.properties : {}
  }
  const counts = catalog.published_operations.filter((operation) => operation.owner_module_id === session.owner_module_id).flatMap((operation) => {
    const props = properties(operation)
    const fields = Object.keys(props)
    const rest = fields.filter((field) => !rowFields.has(field) && !isDifferenceInput(field))
    const [countField = ''] = rest
    const type = props[countField]
    const scalar = isRecord(type) && (type.type === 'number' || type.type === 'string')
    const fromRow = fields.filter((field) => rowFields.has(field))
    if (rest.length !== 1 || !scalar || fromRow.length === 0) return []
    const difference = Object.fromEntries(DIFFERENCE_INPUTS.filter((field) => field in props).map((field) => [field, typeName(props[field])]))
    const reason = isRecord(props.difference_reason) ? props.difference_reason.enum : undefined
    const reasons = Array.isArray(reason) ? reason.filter((option): option is string => typeof option === 'string') : []
    return [{ operation, fields: fromRow, countField, countType: String(type.type), difference, reasons }]
  })
  const closed = catalog.published_queries.filter((query) => query.owner_module_id === session.owner_module_id && query.allowed_fields.includes('variance') && query.allowed_fields.includes('closing_count'))
  const primary = counts.length === 1 ? counts[0] : counts.length === 2 ? counts.find((match) => match.operation.operation === TILL_AND_SHIFT_CLOSE) : undefined
  if (!primary) return problem
  const other = counts.find((match) => match !== primary)
  const expected = catalog.published_queries.find((query) => query.owner_module_id === session.owner_module_id && query.name === EXPECTED_CASH_QUERY)
  const sales = catalog.published_queries.find((query) => query.owner_module_id === session.owner_module_id && query.allowed_fields.includes('sale_count') && query.allowed_fields.includes('status'))
  return { ...primary, operation: primary.operation, fallback: other?.operation, closed, expected, sales }
}

/**
 * The closed till row: tries each published query in catalog order with the till's reference and returns the first
 * row that comes back. An empty result or a 403 (the query is not for this role) moves to the next; other errors throw.
 */
export async function findClosedRow(queries: ApplicationCatalogQuery[], reference: string, run: (query: ApplicationCatalogQuery) => Promise<unknown>): Promise<Row | null> {
  for (const query of queries) {
    try {
      const result = await run(query)
      const rows = isRecord(result) && Array.isArray(result.data) ? result.data : []
      const found = rows.find((entry): entry is Row => isRecord(entry) && entry.name === reference)
      if (found) return found
    } catch (error) {
      if (!(error instanceof UndakitApiError && error.status === 403)) throw error
    }
  }
  return null
}

/** A value for a schema input: a number when the schema says number, else the exact decimal string. */
export const inputValue = (type: string | undefined, text: string) => (type === 'number' ? Number(text) : text)

/** The value for a plan's count field. */
export const countValue = (plan: CloseTillPlan, count: string) => inputValue(plan.countType, count)

/**
 * The difference inputs to send. Each one appears only when the schema declares it: the reason and note only when
 * entered, and the amount left in the drawer always (empty counts as 0) so the Engine can compute taken out.
 */
export function differenceInputs(plan: CloseTillPlan, entry: DifferenceEntry): Row {
  const out: Row = {}
  if ('difference_reason' in plan.difference && entry.reason) out.difference_reason = entry.reason
  if ('difference_note' in plan.difference && entry.note) out.difference_note = entry.note
  if ('left_in_drawer' in plan.difference) out.left_in_drawer = inputValue(plan.difference.left_in_drawer, entry.left || '0')
  if ('closing_counts' in plan.difference && entry.counts?.length) out.closing_counts = entry.counts
  return out
}

/** Counted minus expected in currency units, rounded to the till's precision. NaN when either side is not a number. */
export const localVariance = (counted: string, expected: unknown, precision: number) => Number((Number(counted) - Number(expected)).toFixed(precision))

/** Counted cash that leaves the till: counted minus what is left in the drawer. */
export const takenOut = (counted: string, left: string, precision: number) => Number((Number(counted) - Number(left || 0)).toFixed(precision))

/** True when the difference is over the threshold either way, so the Engine needs a reason. */
export const reasonRequired = (variance: number) => Math.abs(variance) > REASON_OVER

export type Outcome = { kind: 'over' | 'short' | 'exact'; amount: string }

/** Classifies the server's variance (counted minus expected) from its exact decimal string; null when it is not one. */
export function varianceOutcome(variance: unknown): Outcome | null {
  const match = typeof variance === 'string' || typeof variance === 'number' ? /^(-?)(\d+(?:\.\d+)?)$/.exec(String(variance).trim()) : null
  if (!match) return null
  const [, sign, amount] = match
  if (!/[1-9]/.test(amount)) return { kind: 'exact', amount: '0' }
  return { kind: sign ? 'short' : 'over', amount }
}

/** The name of a published query's single input (for example the till session), or '' when its schema has none. */
export function queryInputName(catalog: ApplicationCatalog, query: ApplicationCatalogQuery): string {
  const document = catalog.schemas.find((entry) => entry.ref.id === query.input_schema.id && entry.ref.version === query.input_schema.version)
  return isRecord(document?.schema) && isRecord(document.schema.properties) ? Object.keys(document.schema.properties)[0] ?? '' : ''
}

/** Paid sales in an X-report result: the sum of sale_count over the Paid rows (one row per status and owner). */
export function paidSaleCount(rows: Row[]): number {
  return rows.filter((row) => row.status === 'Paid').reduce((sum, row) => sum + Number(row.sale_count ?? 0), 0)
}

/** Clock time (HH:MM, local) of a server datetime string, or '' when it is missing or not a date. */
export function clockTime(value: unknown): string {
  const date = typeof value === 'string' ? new Date(value.replace(' ', 'T')) : null
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : ''
}

/** Plain words for a refused or failed close; the till stays open on every one of them. */
export function closeFailureMessage(error: unknown): string {
  if (error instanceof UndakitApiError) {
    if (error.status === 403) return error.message || 'You are not allowed to close this till. It may belong to another cashier.'
    if (error.status === 409) return `${(error.message || 'The till changed while you were counting').replace(/\.?$/, '.')} Check it and try again.`
    if (error.status === 400 || error.status === 422) return refusalText(error, 'The count could not be accepted. Check the amount and try again.')
  }
  return 'We could not confirm the till was closed. Try again: it will not be recorded twice.'
}
