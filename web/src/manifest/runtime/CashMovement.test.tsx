// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { UndakitApiError } from '@/lib/api/client'
import { toast, TILL_CONFIRM_TOAST_MS } from '@/components/ui/toast'
import { gateCatalog, gateOperation } from './session-gate.fixture'
import { CashMovement } from './CashMovement'
import { TillSessionContext } from '@/lib/till-session'

const h = vi.hoisted(() => ({ execute: vi.fn() }))
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: { forBusinessScope: () => ({ executePublishedOperation: h.execute }) },
}))
vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/site-settings')>()),
  useSiteSettings: () => ({ data: { currency: 'KES', currency_precision: 0 } }),
}))

const payOutReasons = ['Stock purchase', 'Transport', 'Wages', 'Owner took cash', 'Other']
const payInReasons = ['Change from the bank', 'Owner added cash', 'Other']
const approval = { type: 'validation', message: 'Needs owner approval (coming soon)', doctype: 'Cash Movement' }
const movement = (name: string, reasons: string[]) => gateOperation(name, {
  till_session: { type: 'string' }, amount: { type: 'number' }, reason: { type: 'string', enum: reasons }, note: { type: 'string' },
} as Record<string, { type?: string }>)
const catalog = () => gateCatalog([movement('record_pay_out', payOutReasons), movement('record_pay_in', payInReasons)])
const legacyCatalog = () => gateCatalog([gateOperation('record_cash_movement', {
  till_session: { type: 'string' }, direction: { type: 'string' }, amount: { type: 'number' }, reason: { type: 'string', enum: [...payOutReasons, ...payInReasons] }, note: { type: 'string' },
} as Record<string, { type?: string }>)])
const row = { name: 'TILL-1', shift: 'SH-1', opening_float: '2000' }
const completed = { status: 'completed', operation_ref: 'desk.core~desk.drawer~record_pay_out', execution_id: 'ex-1', output: { reference: 'CM-1' } }

const onDone = vi.fn<() => void>()
beforeEach(() => { onDone.mockReset(); h.execute.mockReset() })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

function renderStep(cat = catalog()) {
  const session = cat.published_queries.find((query) => query.name === 'my_session')!
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><TillSessionContext.Provider value={{ ownerModuleId: 'desk.core', till: row.name, register: 'REG-1', location: 'LOC-1' }}><CashMovement catalog={cat} session={session} onDone={onDone} /></TillSessionContext.Provider></QueryClientProvider>)
}
const amountInput = () => screen.getByLabelText('Amount')
const record = () => fireEvent.click(screen.getByRole('button', { name: /^Record / }))

describe('cash in or out step', () => {
  it('records a pay-out through the published operation, then toasts and returns to the sale', async () => {
    const show = vi.spyOn(toast, 'show')
    h.execute.mockResolvedValue(completed)
    renderStep()
    fireEvent.change(amountInput(), { target: { value: '500' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Transport' }))
    expect(screen.getByText('Record pay-out of KES 500')).toBeTruthy()
    record()
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    expect(h.execute).toHaveBeenCalledWith(expect.objectContaining({ operation: 'record_pay_out' }), { till_session: 'TILL-1', amount: 500, reason: 'Transport' }, expect.any(String))
    expect(show).toHaveBeenCalledWith({ message: expect.stringMatching(/^Pay-out of KES\s500 recorded\. Open the drawer\.$/), durationMs: TILL_CONFIRM_TOAST_MS, tillSurface: 'step' })
  })

  it('sends a pay-in with its note, and labels the button as a pay-in', async () => {
    h.execute.mockResolvedValue(completed)
    renderStep()
    fireEvent.click(screen.getByRole('radio', { name: 'Pay in' }))
    fireEvent.change(amountInput(), { target: { value: '200' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Change from the bank' }))
    fireEvent.change(screen.getByLabelText(/Note/), { target: { value: 'Bank top-up' } })
    expect(screen.getByText('Record pay-in of KES 200')).toBeTruthy()
    record()
    await waitFor(() => expect(h.execute).toHaveBeenCalled())
    expect(h.execute.mock.calls[0][0]).toMatchObject({ operation: 'record_pay_in' })
    expect(h.execute.mock.calls[0][1]).toEqual({ till_session: 'TILL-1', amount: 200, reason: 'Change from the bank', note: 'Bank top-up' })
  })

  it('asks for an amount and a reason before it calls the Engine', () => {
    renderStep()
    record()
    expect(screen.getByText('Enter how much.')).toBeTruthy()
    expect(screen.getByText('Pick a reason.')).toBeTruthy()
    expect(h.execute).not.toHaveBeenCalled()
    expect(onDone).not.toHaveBeenCalled()
  })

  it('shows the Engine approval refusal from the error details, and stays on the step', async () => {
    h.execute.mockRejectedValue(new UndakitApiError('validation failed', 'validation.failed', 422, undefined, [approval] as never))
    renderStep()
    fireEvent.change(amountInput(), { target: { value: '1500' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Wages' }))
    record()
    expect((await screen.findByRole('alert')).textContent).toBe('Needs owner approval (coming soon)')
    expect(screen.queryByText('validation failed')).toBeNull()
    expect(onDone).not.toHaveBeenCalled()
  })

  it('shows a refusal returned as a rejected receipt the same way', async () => {
    h.execute.mockResolvedValue({ status: 'rejected', operation_ref: 'x', execution_id: 'ex-2', revision: '1', business_scope: {}, error: { type: 'validation', message: 'validation failed', details: [approval] } })
    renderStep()
    fireEvent.change(amountInput(), { target: { value: '1500' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Wages' }))
    record()
    expect((await screen.findByRole('alert')).textContent).toBe('Needs owner approval (coming soon)')
  })

  it('draws no back control of its own: the till header carries the one back', () => {
    renderStep()
    expect(screen.queryByRole('button', { name: 'Back to the sale' })).toBeNull()
  })

  it('shows each direction only its own reasons, and clears the reason when the direction changes', () => {
    renderStep()
    payOutReasons.forEach((reason) => expect(screen.getByRole('radio', { name: reason })).toBeTruthy())
    expect(screen.queryByRole('radio', { name: 'Change from the bank' })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Transport' }))
    expect(screen.getByRole('radio', { name: 'Transport' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('radio', { name: 'Pay in' }))
    expect(screen.getByRole('radiogroup', { name: 'Reason' }).querySelectorAll('[aria-checked="true"]')).toHaveLength(0)
    expect(screen.queryByRole('radio', { name: 'Transport' })).toBeNull()
    payInReasons.forEach((reason) => expect(screen.getByRole('radio', { name: reason })).toBeTruthy())
  })

  it('falls back to record_cash_movement with the direction input while the new operations are not published', async () => {
    h.execute.mockResolvedValue({ ...completed, operation_ref: 'desk.core~desk.drawer~record_cash_movement' })
    renderStep(legacyCatalog())
    fireEvent.click(screen.getByRole('radio', { name: 'Pay in' }))
    fireEvent.change(amountInput(), { target: { value: '200' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Owner added cash' }))
    record()
    await waitFor(() => expect(h.execute).toHaveBeenCalled())
    expect(h.execute.mock.calls[0][0]).toMatchObject({ operation: 'record_cash_movement' })
    expect(h.execute.mock.calls[0][1]).toEqual({ till_session: 'TILL-1', direction: 'In', amount: 200, reason: 'Owner added cash' })
  })
})
