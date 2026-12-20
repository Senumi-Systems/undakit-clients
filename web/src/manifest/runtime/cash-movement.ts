import type { ApplicationCatalog, ApplicationCatalogOperation, ApplicationCatalogQuery } from '@/generated/engine-v2'
import { UndakitApiError } from '@/lib/api/client'

type Row = Record<string, unknown>
export type MovementDirection = 'Out' | 'In'

export interface MovementOperation {
  operation: ApplicationCatalogOperation
  /** The operation input that names the open till session; its value is the session row's name. */
  sessionField: string
  amountType?: string
  /** Reason values this operation accepts, from its own input schema. */
  reasons: string[]
  /** Only the superseded record_cash_movement takes the direction; the pay-out and pay-in operations set it themselves. */
  takesDirection: boolean
}

/** One operation per direction: record_pay_out for Out, record_pay_in for In. */
export type CashMovementPlan = Record<MovementDirection, MovementOperation>

const PAY_OUT = 'record_pay_out'
const PAY_IN = 'record_pay_in'
const NOT_SET_UP = { problem: 'Cash in or out is not set up for this register yet.' }
const isRecord = (value: unknown): value is Row => value !== null && typeof value === 'object' && !Array.isArray(value)
const isString = (value: unknown): value is string => typeof value === 'string'
const NON_SESSION_INPUTS = ['amount', 'reason', 'note', 'direction']

/**
 * One movement operation from its input schema: amount and reason, with the direction input for the
 * superseded operation only, and exactly one session input (the till's reference). Null when it does not fit.
 */
function movementOperation(catalog: ApplicationCatalog, operation: ApplicationCatalogOperation, takesDirection: boolean): MovementOperation | null {
  const document = catalog.schemas.find((entry) => entry.ref.id === operation.input_schema.id && entry.ref.version === operation.input_schema.version)
  const schema = isRecord(document?.schema) && isRecord(document.schema.properties) ? document.schema.properties : {}
  const fields = Object.keys(schema)
  const required = takesDirection ? ['direction', 'amount', 'reason'] : ['amount', 'reason']
  const sessionFields = fields.filter((field) => !NON_SESSION_INPUTS.includes(field))
  const reason = isRecord(schema.reason) ? schema.reason : {}
  const reasons = Array.isArray(reason.enum) ? reason.enum.filter(isString) : []
  if (!required.every((field) => fields.includes(field)) || sessionFields.length !== 1 || reasons.length === 0) return null
  const amount = isRecord(schema.amount) ? schema.amount : {}
  return { operation, sessionField: sessionFields[0], amountType: isString(amount.type) ? amount.type : undefined, reasons, takesDirection }
}

/**
 * The movement operations for the till: record_pay_out and record_pay_in, found by the session query's owner
 * module and their inputs, each giving its own reason list. While either is not published, the superseded
 * record_cash_movement serves both directions, its direction input and union of reasons. A plain problem when neither fits.
 */
export function cashMovementPlan(catalog: ApplicationCatalog, session: ApplicationCatalogQuery): CashMovementPlan | { problem: string } {
  const owned = catalog.published_operations.filter((operation) => operation.owner_module_id === session.owner_module_id)
  const fitting = (takesDirection: boolean) => owned.flatMap((operation) => {
    const found = movementOperation(catalog, operation, takesDirection)
    return found ? [found] : []
  })
  const direct = fitting(false)
  const payOut = direct.find((entry) => entry.operation.operation === PAY_OUT)
  const payIn = direct.find((entry) => entry.operation.operation === PAY_IN)
  if (payOut && payIn) return { Out: payOut, In: payIn }
  const [only, ...rest] = fitting(true)
  if (!only || rest.length > 0) return NOT_SET_UP
  return { Out: only, In: only }
}

/**
 * The Engine's own refusal text, from the error details (a list of validation errors). The top-level message
 * is only the generic "validation failed", so the detail message is the one to show. Null when there is none.
 */
export function refusalDetail(details: unknown): string | null {
  const list = Array.isArray(details) ? details : isRecord(details) && Array.isArray(details.errors) ? details.errors : []
  const found = list.find((entry): entry is Row => isRecord(entry) && typeof entry.message === 'string' && entry.message !== '')
  return typeof found?.message === 'string' ? found.message : null
}

/** The words to show for a refused or failed movement: the detail message first, then the error's own message. */
export function movementFailureMessage(error: unknown, fallback: string): string {
  if (error instanceof UndakitApiError) return refusalDetail(error.details) ?? (error.message || fallback)
  return fallback
}
