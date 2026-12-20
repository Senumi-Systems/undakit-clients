import { describe, expect, it } from 'vitest'
import { UndakitApiError } from '@/lib/api/client'
import { gateCatalog, gateOperation } from './session-gate.fixture'
import { cashMovementPlan, movementFailureMessage, refusalDetail } from './cash-movement'

const payOutReasons = ['Stock purchase', 'Transport', 'Wages', 'Owner took cash', 'Other']
const payInReasons = ['Change from the bank', 'Owner added cash', 'Other']
const movement = (name: string, reasons: string[], extra: Record<string, unknown> = {}) => gateOperation(name, {
  till_session: { type: 'string' }, amount: { type: 'number' }, reason: { type: 'string', enum: reasons }, note: { type: 'string' }, ...extra,
} as Record<string, { type?: string }>)
const legacyMovement = (name = 'record_cash_movement') => gateOperation(name, {
  till_session: { type: 'string' }, direction: { type: 'string' }, amount: { type: 'number' }, reason: { type: 'string', enum: [...payOutReasons, ...payInReasons] }, note: { type: 'string' },
} as Record<string, { type?: string }>)
const payOut = () => movement('record_pay_out', payOutReasons)
const payIn = () => movement('record_pay_in', payInReasons)
const session = (catalog: ReturnType<typeof gateCatalog>) => catalog.published_queries.find((query) => query.name === 'my_session')!

describe('cashMovementPlan', () => {
  it('finds record_pay_out and record_pay_in by the session owner and inputs, each with its own reasons', () => {
    const catalog = gateCatalog([payOut(), payIn()])
    const plan = cashMovementPlan(catalog, session(catalog))
    expect(plan).toMatchObject({
      Out: { operation: { operation: 'record_pay_out' }, sessionField: 'till_session', amountType: 'number', reasons: payOutReasons, takesDirection: false },
      In: { operation: { operation: 'record_pay_in' }, sessionField: 'till_session', amountType: 'number', reasons: payInReasons, takesDirection: false },
    })
  })

  it('falls back to record_cash_movement for both directions while the new operations are not published', () => {
    const catalog = gateCatalog([payOut(), legacyMovement()])
    const plan = cashMovementPlan(catalog, session(catalog))
    expect(plan).toMatchObject({
      Out: { operation: { operation: 'record_cash_movement' }, takesDirection: true },
      In: { operation: { operation: 'record_cash_movement' }, takesDirection: true },
    })
    expect(plan).toMatchObject({ Out: { reasons: [...payOutReasons, ...payInReasons] } })
  })

  it('ignores operations without the movement inputs, and shows a plain problem when none or several match', () => {
    const none = gateCatalog([gateOperation('record_sale', { till_session: { type: 'string' }, items: { type: 'array' } })])
    expect(cashMovementPlan(none, session(none))).toEqual({ problem: expect.stringMatching(/not set up/i) })
    const twice = gateCatalog([legacyMovement('record_cash_movement'), legacyMovement('record_cash_move')])
    expect(cashMovementPlan(twice, session(twice))).toEqual({ problem: expect.stringMatching(/not set up/i) })
  })

  it('matches only the session owner module', () => {
    const catalog = gateCatalog([payOut(), payIn()])
    catalog.published_operations = catalog.published_operations.map((operation) => (operation.operation === 'record_pay_in' ? { ...operation, owner_module_id: 'other.core' } : operation))
    expect(cashMovementPlan(catalog, session(catalog))).toEqual({ problem: expect.stringMatching(/not set up/i) })
  })
})

describe('refusalDetail and movementFailureMessage', () => {
  const approval = { type: 'validation', message: 'Needs owner approval (coming soon)', doctype: 'Cash Movement', predicate: '(if (== direction "Out") (<= amount 1000) 1)' }

  it('takes the Engine message from the error details, not the generic top-level message', () => {
    expect(refusalDetail([approval])).toBe('Needs owner approval (coming soon)')
    expect(refusalDetail({ errors: [approval] })).toBe('Needs owner approval (coming soon)')
    expect(refusalDetail(undefined)).toBeNull()
    expect(refusalDetail([{ type: 'validation', message: '' }])).toBeNull()
  })

  it.each([
    ['an API refusal with details', new UndakitApiError('validation failed', 'validation.failed', 422, undefined, [approval] as never), 'Needs owner approval (coming soon)'],
    ['an API refusal without details', new UndakitApiError('Till is not open for you', 'error', 403), 'Till is not open for you'],
    ['a non-API failure', new Error('network down'), 'We could not record it. Try again.'],
  ])('maps %s to the words the register shows', (_, error, expected) => {
    expect(movementFailureMessage(error, 'We could not record it. Try again.')).toBe(expected)
  })
})
