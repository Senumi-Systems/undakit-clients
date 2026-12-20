import { describe, expect, it } from 'vitest'
import { UndakitApiError } from './client'
import { manualLineKey, paymentLineKey, paymentLinesOf, resolvePaymentIntents, type PaymentIntentRequester } from './payments'

const payment = { source_doctype: 'Sale', lines_field: 'payments', reference_field: 'reference', amount_field: 'amount', currency_field: 'currency' }
const tillPayment = { ...payment, settles_at_till: ['Cash'] }
const base = { sessionId: 's1', currency: 'KES', payment, operationRef: 'pos.record_sale' }
const cash = [{ method: 'Cash', amount: 100 }]

describe('resolvePaymentIntents', () => {
  it('does not request an external intent for a till-settled cash line', async () => {
    const request = async () => ({ id: 'should_not_exist', provider: 'cash', state: 'confirmed' as const })
    const res = await resolvePaymentIntents({ ...base, payment: tillPayment, lines: cash, request })
    expect(res.lines).toEqual(cash)
  })
  it('gives a cash line a confirmed intent reference', async () => {
    const request: PaymentIntentRequester = async (body) => ({ id: 'pi_1', provider: body.provider, state: 'confirmed' })
    const res = await resolvePaymentIntents({ ...base, lines: cash, request })
    expect(res.lines[0].reference).toBe('pi_1')
    expect(res.pending).toEqual([])
  })

  it('replays with the same idempotency key', async () => {
    const keys: string[] = []
    const request: PaymentIntentRequester = async (body, key) => { keys.push(key); return { id: 'pi_1', provider: body.provider, state: 'confirmed' } }
    await resolvePaymentIntents({ ...base, lines: cash, request })
    await resolvePaymentIntents({ ...base, lines: cash, request })
    expect(keys).toEqual([paymentLineKey('s1', 0), paymentLineKey('s1', 0)])
  })

  it('reports pending and failed mobile money intents', async () => {
    const states = ['pending', 'failed'] as const
    let i = 0
    const request: PaymentIntentRequester = async (body) => ({ id: `pi_${i}`, provider: body.provider, state: states[i++], failure_reason: 'declined' })
    const lines = [{ method: 'Mobile Money', amount: 5 }, { method: 'Mobile Money', amount: 6 }]
    const res = await resolvePaymentIntents({ ...base, lines, request })
    expect(res.pending).toEqual(['mpesa'])
    expect(res.failed).toEqual(['mpesa: declined'])
  })

  it('sends the published operation_ref on every intent request', async () => {
    const bodies: unknown[] = []
    const request: PaymentIntentRequester = async (body) => { bodies.push(body); return { id: 'pi_2', provider: body.provider, state: 'confirmed' } }
    await resolvePaymentIntents({ ...base, lines: [{ method: 'Cash', amount: 1 }, { method: 'Cash', amount: 2 }], request })
    expect(bodies).toHaveLength(2)
    for (const body of bodies) expect(body).toMatchObject({ operation_ref: 'pos.record_sale', source_doctype: 'Sale' })
  })

  it('uses the descriptor source_doctype and custom field names', async () => {
    const bodies: unknown[] = []
    const request: PaymentIntentRequester = async (body) => { bodies.push(body); return { id: 'pi_9', provider: body.provider, state: 'confirmed' } }
    const custom = { source_doctype: 'Order', lines_field: 'tenders', reference_field: 'ref', amount_field: 'paid', currency_field: 'ccy' }
    const res = await resolvePaymentIntents({ ...base, payment: custom, lines: [{ method: 'Cash', paid: 7, ccy: 'USD' }], request })
    expect(bodies[0]).toMatchObject({ source_doctype: 'Order', amount: '7', currency: 'USD' })
    expect(res.lines[0].ref).toBe('pi_9')
  })

  it('requests Daraja with the Undakit source and method ID, keeping provider-only fields off the Sale line', async () => {
    let body: unknown
    let key = ''
    const request: PaymentIntentRequester = async (input, idempotencyKey) => {
      body = input; key = idempotencyKey
      return { id: 'pi_stk', provider: 'daraja', state: 'unknown' }
    }
    const res = await resolvePaymentIntents({
      ...base, sourceId: 'SALE-42', sourceRevision: '3',
      lines: [{ method: 'Mobile Money', amount: 60, currency: 'KES', payment_account: 'PA-1', verification: 'provider_confirmed', collection_mode: 'stk', contact: '254712345678' }],
      request,
    })
    expect(body).toEqual({
      provider: 'daraja', amount: '60', currency: 'KES', source_doctype: 'Sale',
      source_id: 'SALE-42', source_revision: '3', operation_ref: 'pos.record_sale',
      payment_method_id: 'PA-1', contact: '254712345678',
    })
    expect(key).toBe(paymentLineKey('s1', 0))
    expect(res.unknown).toEqual(['daraja'])
    expect(res.pending).toEqual([])
    expect(res.lines[0]).toEqual({
      method: 'Mobile Money', amount: 60, currency: 'KES', payment_account: 'PA-1',
      verification: 'provider_confirmed', reference: 'pi_stk',
    })
  })
})

describe('paymentLinesOf', () => {
  it('requests no payment lines without a descriptor', () => {
    expect(paymentLinesOf({ payments: cash })).toEqual([])
    expect(paymentLinesOf({ payments: cash }, payment)).toEqual(cash)
  })
})

describe('manual mobile money intents', () => {
  const manual = { method: 'Mobile Money', amount: 60, currency: 'KES', payment_account: 'PA-1', verification: 'manually_recorded', confirmation_code: 'QWE123' }

  it('asks the manual provider for the account and code, and keeps the code off the sale line', async () => {
    const calls: { body: unknown; key: string }[] = []
    const request: PaymentIntentRequester = async (body, key) => { calls.push({ body, key }); return { id: `pi_${calls.length}`, provider: body.provider, state: 'confirmed' } }
    const res = await resolvePaymentIntents({ ...base, lines: [cash[0], manual], request })
    expect(calls[0].body).toEqual({ provider: 'cash', amount: '100', currency: 'KES', source_doctype: 'Sale', operation_ref: 'pos.record_sale' })
    expect(calls[1].body).toEqual({ provider: 'manual', amount: '60', currency: 'KES', source_doctype: 'Sale', operation_ref: 'pos.record_sale', payment_account: 'PA-1', reference: 'QWE123' })
    expect(res.lines[1]).toEqual({ method: 'Mobile Money', amount: 60, currency: 'KES', payment_account: 'PA-1', verification: 'manually_recorded', reference: 'pi_2' })
    expect(JSON.stringify(res.lines)).not.toContain('QWE123')
  })

  it('keys a manual intent by what is recorded, so a retry or a new attempt replays it instead of burning the code', async () => {
    const keys: string[] = []
    const request: PaymentIntentRequester = async (body, key) => { keys.push(key); return { id: 'pi_1', provider: body.provider, state: 'confirmed' } }
    await resolvePaymentIntents({ ...base, sessionId: 's1', lines: [manual], request })
    await resolvePaymentIntents({ ...base, sessionId: 's2', lines: [cash[0], manual], request })
    expect(keys[0]).toBe(keys[2])
    expect(keys[2]).toBe(manualLineKey(manual))
    expect(keys[1]).toBe(paymentLineKey('s2', 0))
  })

  it.each([
    ['another code', { ...manual, confirmation_code: 'ZZZ999' }],
    ['another amount', { ...manual, amount: 61 }],
    ['another account', { ...manual, payment_account: 'PA-2' }],
  ])('uses a different key for %s', (_name, other) => {
    expect(manualLineKey(other)).not.toBe(manualLineKey(manual))
  })

  it('keys the next sale\'s intent afresh, so a reused code reaches the Engine\'s duplicate check', () => {
    expect(manualLineKey(manual, 'amount', 'currency', 'sale-1')).not.toBe(manualLineKey(manual, 'amount', 'currency', 'sale-2'))
    expect(manualLineKey(manual, 'amount', 'currency', 'sale-1')).toBe(manualLineKey(manual, 'amount', 'currency', 'sale-1'))
  })

  it('treats the code case and spacing as the same code', () => {
    expect(manualLineKey({ ...manual, confirmation_code: ' qwe123 ' })).toBe(manualLineKey(manual))
  })

  it.each([
    ['this payment reference was already recorded'],
    ['payment account is disabled'],
    ['payment currency does not match the account currency'],
  ])('lets the Engine refusal "%s" through unchanged', async (message) => {
    const request: PaymentIntentRequester = async () => { throw new UndakitApiError(message, 'validation', 400) }
    await expect(resolvePaymentIntents({ ...base, lines: [manual], request })).rejects.toMatchObject({ message, status: 400 })
  })
})
