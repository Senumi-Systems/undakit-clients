import { describe, expect, it, vi } from 'vitest'
import { UndakitApiError } from '@/lib/api/client'
import { gateCatalog, gateOperation } from './session-gate.fixture'
import { clockTime, closeFailureMessage, closeTillPlan, countValue, differenceInputs, findClosedRow, localVariance, reasonRequired, refusalText, takenOut, varianceOutcome, type CloseTillPlan } from './close-till'

const close = gateOperation('close_till', { shift: { type: 'string' }, closing_count: { type: 'number' } })
const closeSession = gateOperation('close_session', { shift: { type: 'string' }, closing_count: { type: 'number' } })
const shut = gateOperation('close_shift', { register: { type: 'string' } })
const session = (catalog: ReturnType<typeof gateCatalog>) => catalog.published_queries.find((query) => query.name === 'my_session')!
const plan = (catalog: ReturnType<typeof gateCatalog>) => closeTillPlan(catalog, session(catalog)) as CloseTillPlan
const withClosed = (catalog: ReturnType<typeof gateCatalog>, ...names: string[]) => {
  for (const name of names) catalog.published_queries.push({ ...session(catalog), name, allowed_fields: ['name', 'closing_count', 'variance'] })
  return catalog
}

describe('closeTillPlan', () => {
  it('finds the one closing operation by the session owner and its inputs, with no second operation', () => {
    const only = plan(gateCatalog([close, shut]))
    expect(only.operation.operation).toBe('close_till')
    expect(only.fields).toEqual(['shift'])
    expect(only.countField).toBe('closing_count')
    expect(only.fallback).toBeUndefined()
    expect(plan(gateCatalog([shut, closeSession])).operation.operation).toBe('close_session')
  })

  it('prefers close_session over the plain till close, which becomes the fallback in either catalog order', () => {
    for (const extra of [[close, closeSession], [closeSession, close]]) {
      const both = plan(gateCatalog(extra))
      expect(both.operation.operation).toBe('close_session')
      expect(both.fallback?.operation).toBe('close_till')
    }
  })

  it('shows a plain problem instead of guessing when none match or the several matches are ambiguous', () => {
    const none = gateCatalog()
    expect(closeTillPlan(none, session(none))).toEqual({ problem: expect.stringMatching(/not set up/i) })
    const twice = gateCatalog([close, gateOperation('count_till', { shift: { type: 'string' }, counted: { type: 'string' } })])
    expect(closeTillPlan(twice, session(twice))).toEqual({ problem: expect.stringMatching(/not set up/i) })
    const thrice = gateCatalog([close, closeSession, gateOperation('count_till', { shift: { type: 'string' }, counted: { type: 'string' } })])
    expect(closeTillPlan(thrice, session(thrice))).toEqual({ problem: expect.stringMatching(/not set up/i) })
  })

  it('lists every closed-till query in catalog order, for roles that see more than one', () => {
    const catalog = withClosed(gateCatalog([closeSession]), 'closed_session', 'my_closed_session')
    expect(plan(catalog).closed.map((query) => query.name)).toEqual(['closed_session', 'my_closed_session'])
    expect(plan(gateCatalog([closeSession])).closed).toEqual([])
  })

  it('sends a number when the schema says number, else the exact decimal string', () => {
    const catalog = gateCatalog([gateOperation('close_till', { shift: { type: 'string' }, closing_count: { type: 'string' } })])
    expect(countValue(plan(catalog), '12.50')).toBe('12.50')
    expect(countValue(plan(gateCatalog([close])), '12.5')).toBe(12.5)
  })
})

describe('findClosedRow', () => {
  const queries = withClosed(gateCatalog([closeSession]), 'closed_session', 'my_closed_session').published_queries.slice(-2)
  const row = { name: 'TILL-1', variance: '-10' }

  it.each([
    ['an empty result', async () => ({ data: [] })],
    ['a 403', async () => { throw new UndakitApiError('forbidden', 'x', 403) }],
    ['a row for another till', async () => ({ data: [{ name: 'TILL-9' }] })],
  ])('moves on after %s and returns the next query\'s row', async (_label, first) => {
    const run = vi.fn(async (query: { name: string }) => query.name === 'closed_session' ? first() : { data: [row] })
    expect(await findClosedRow(queries, 'TILL-1', run)).toBe(row)
    expect(run.mock.calls.map((call) => call[0].name)).toEqual(['closed_session', 'my_closed_session'])
  })

  it('stops at the first query that returns the row', async () => {
    const run = vi.fn(async () => ({ data: [row] }))
    expect(await findClosedRow(queries, 'TILL-1', run)).toBe(row)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('returns null when none returns it and rethrows other failures', async () => {
    expect(await findClosedRow(queries, 'TILL-1', async () => ({ data: [] }))).toBeNull()
    await expect(findClosedRow(queries, 'TILL-1', async () => { throw new UndakitApiError('down', 'x', 500) })).rejects.toThrow('down')
  })
})

describe('varianceOutcome and failure wording', () => {
  it.each([
    ['-10', { kind: 'short', amount: '10' }], ['0.10', { kind: 'over', amount: '0.10' }],
    ['0.00', { kind: 'exact', amount: '0' }], ['-0.00', { kind: 'exact', amount: '0' }], [5, { kind: 'over', amount: '5' }],
  ])('classifies %s from the server value without float math', (value, expected) => expect(varianceOutcome(value)).toEqual(expected))
  it.each([[undefined], [null], ['abc']])('has no outcome for %s', (value) => expect(varianceOutcome(value)).toBeNull())

  it.each([
    [403, 'This till belongs to another cashier', /belongs to another cashier/],
    [403, '', /not allowed to close this till/i],
    [409, 'Till changed', /Till changed\. Check it/],
    [422, 'No open till for this shift', /No open till/],
    [400, '', /count could not be accepted/i],
  ])('maps %s to plain words', (status, message, expected) => expect(closeFailureMessage(new UndakitApiError(message, 'x', status))).toMatch(expected))
  it('says a network failure is not confirmed and safe to retry', () => expect(closeFailureMessage(new Error('boom'))).toMatch(/will not be recorded twice/i))
})

describe('closeTillPlan with the difference inputs', () => {
  const withDifference = gateOperation('close_session', {
    shift: { type: 'string' }, closing_count: { type: 'number' },
    difference_reason: { type: 'string', enum: ['Wrong change given', 'Sale not rung up'] }, difference_note: { type: 'string' }, left_in_drawer: { type: 'number' },
  })

  it('still finds the count when the difference inputs are declared, and reads their types and reason options', () => {
    const found = plan(gateCatalog([shut, withDifference]))
    expect(found.operation.operation).toBe('close_session')
    expect(found.fields).toEqual(['shift'])
    expect(found.countField).toBe('closing_count')
    expect(found.countType).toBe('number')
    expect(found.difference).toEqual({ difference_reason: 'string', difference_note: 'string', left_in_drawer: 'number' })
    expect(found.reasons).toEqual(['Wrong change given', 'Sale not rung up'])
  })

  it('treats an older schema without the difference inputs as before', () => {
    const older = plan(gateCatalog([closeSession]))
    expect(older.countField).toBe('closing_count')
    expect(older.difference).toEqual({})
    expect(older.reasons).toEqual([])
  })

  it('still refuses to guess when a second scalar that is not a difference input appears', () => {
    const extra = gateOperation('close_session', { shift: { type: 'string' }, closing_count: { type: 'number' }, note: { type: 'string' } })
    const catalog = gateCatalog([extra])
    expect(closeTillPlan(catalog, session(catalog))).toEqual({ problem: expect.stringMatching(/not set up/i) })
  })
})

describe('clockTime', () => {
  it('formats a server datetime as local HH:MM, or nothing when it is not a date', () => {
    expect(clockTime('2026-11-18 07:58:00')).toBe('07:58')
    expect(clockTime('2026-11-18 21:06:00')).toBe('21:06')
    expect(clockTime(undefined)).toBe('')
    expect(clockTime('not a date')).toBe('')
  })
})

describe('difference step helpers', () => {
  const full = plan(gateCatalog([gateOperation('close_session', {
    shift: { type: 'string' }, closing_count: { type: 'number' }, difference_reason: { type: 'string', enum: ['Sale not rung up'] },
    difference_note: { type: 'string' }, left_in_drawer: { type: 'number' },
  })]))
  const older = plan(gateCatalog([closeSession]))

  it('sends only the difference inputs the schema declares, with left in the drawer as 0 when empty', () => {
    expect(differenceInputs(older, { reason: 'Sale not rung up', note: 'x', left: '200' })).toEqual({})
    expect(differenceInputs(full, { reason: '', note: '', left: '' })).toEqual({ left_in_drawer: 0 })
    expect(differenceInputs(full, { reason: 'Sale not rung up', note: 'Forgot one tea', left: '200' })).toEqual({ difference_reason: 'Sale not rung up', difference_note: 'Forgot one tea', left_in_drawer: 200 })
  })

  it.each([
    ['declared, with lines', { closing_counts: { type: 'array' } }, [{ denomination: 1000, quantity: 2 }], { closing_counts: [{ denomination: 1000, quantity: 2 }] }],
    ['declared, no lines (plain total)', { closing_counts: { type: 'array' } }, [], {}],
    ['not declared, with lines', {}, [{ denomination: 1000, quantity: 2 }], {}],
  ])('sends closing_counts only when the schema declares it and lines are given: %s', (_name, extra, counts, sent) => {
    const withCounts = plan(gateCatalog([gateOperation('close_session', { shift: { type: 'string' }, closing_count: { type: 'number' }, ...extra })]))
    expect(differenceInputs(withCounts, { reason: '', note: '', left: '', counts })).toEqual(sent)
  })

  it('keeps the count as the one scalar when closing_counts is declared', () => {
    const withCounts = plan(gateCatalog([gateOperation('close_session', { shift: { type: 'string' }, closing_count: { type: 'number' }, closing_counts: { type: 'array' } })]))
    expect(withCounts.countField).toBe('closing_count')
  })

  it.each([
    [-101, true], [-100, false], [0, false], [100, false], [100.01, true],
  ])('requires a reason only over KES 100 either way: variance %s needs one: %s', (variance, required) => {
    expect(reasonRequired(variance)).toBe(required)
  })

  it('computes the variance and taken out from exact decimal strings', () => {
    expect(localVariance('350', '750', 2)).toBe(-400)
    expect(localVariance('750', '750.00', 2)).toBe(0)
    expect(takenOut('350', '200', 2)).toBe(150)
    expect(takenOut('350', '', 2)).toBe(350)
  })

  it('maps a refusal to the detail message, else the error message, else the fallback', () => {
    expect(refusalText({ message: 'validation failed', details: [{ message: 'Pick a reason before closing.' }] })).toBe('Pick a reason before closing.')
    expect(refusalText({ message: 'This shift is already closed' })).toBe('This shift is already closed')
    expect(refusalText(undefined, 'fallback')).toBe('fallback')
  })
})
