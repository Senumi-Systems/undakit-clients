// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ApplicationCatalog } from '@/generated/engine-v2'
import { UndakitApiError } from '@/lib/api/client'
import { withRouter } from '@/test/with-router'
import { BusinessCatalogContext } from '@/lib/business-catalog-context'
import { gateCatalog, gateManifest, gateOperation } from './session-gate.fixture'
import { SessionGate } from './SessionGate'

const h = vi.hoisted(() => ({ items: [] as unknown[], rows: {} as Record<string, unknown[]>, query: vi.fn(), execute: vi.fn(), navigate: vi.fn(), settings: {} as Record<string, unknown> }))
vi.mock('@tanstack/react-router', async (importOriginal) => ({ ...(await importOriginal<typeof import('@tanstack/react-router')>()), useNavigate: () => h.navigate }))
vi.mock('@/lib/cart-store', () => ({ useScopedCart: () => ({ items: h.items, held: [], scopeKey: '' }) }))
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: { forBusinessScope: () => ({ executePublishedQuery: h.query, executePublishedOperation: h.execute }) },
}))
vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/site-settings')>()),
  useSiteSettings: () => ({ data: h.settings }),
}))

const session = { name: 'TILL-1', shift: 'SH-1', register: 'REG-2', location: 'LOC-1', cashier: 'ann@example.com', opening_float: '500', expected_cash: '750', creation: '2026-11-06 08:05:00' }
const closedRow = (variance: string, counted = '740') => ({ name: 'TILL-1', shift: 'SH-1', opening_float: '500', expected_cash: '750', closing_count: counted, variance })

const closeFields = (countType: string) => ({ shift: { type: 'string' }, closing_count: { type: countType } })
function catalogWith(countType = 'number', queries = ['closed_session'], operations = ['close_session', 'close_till']) {
  const catalog = gateCatalog([...operations.map((name) => gateOperation(name, closeFields(countType))), gateOperation('close_shift', { register: { type: 'string' } })])
  for (const name of queries) catalog.published_queries.push({ ...catalog.published_queries[0], name, allowed_fields: ['name', 'shift', 'expected_cash', 'closing_count', 'variance'], route: `/q/${name}` })
  return catalog
}
let invalidated: ReturnType<typeof vi.spyOn>
function renderGate(catalog = catalogWith()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  invalidated = vi.spyOn(client, 'invalidateQueries')
  return render(withRouter(<QueryClientProvider client={client}><BusinessCatalogContext.Provider value={catalog}>
    <SessionGate manifest={gateManifest()}>{(chip, actions) => <div><span>Register body</span>{chip}{actions}</div>}</SessionGate>
  </BusinessCatalogContext.Provider></QueryClientProvider>))
}
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const keys = (digits: string) => { for (const key of digits) tap(key) }
async function startClosing() {
  await screen.findByText('Register body')
  tap('Till menu')
  fireEvent.click(screen.getByRole('menuitem', { name: /Close till and end shift/ }))
  await screen.findByRole('heading', { name: 'Count the cash drawer' })
}
const closeOk = { status: 'completed', operation_ref: 'desk.core~desk.drawer~close_session', execution_id: 'ex-1', output: { reference: 'TILL-1' } }

beforeEach(() => {
  h.items = []
  h.settings = { currency: 'KES', currency_precision: 2 }
  h.rows = { my_session: [session], closed_session: [closedRow('-10')] }
  h.query.mockImplementation(async (query: { name: string }) => ({ data: h.rows[query.name] ?? [] }))
  h.execute.mockReset().mockResolvedValue(closeOk)
  h.query.mockClear()
})
afterEach(cleanup)

describe('Close till flow', () => {
  it('counts blind: the count step never shows the expected cash, and a keypad capped at currency precision keeps no free-text box', async () => {
    renderGate()
    await startClosing()
    expect(screen.queryByText(/Expected/)).toBeNull()
    expect(screen.queryByText('750')).toBeNull()
    keys('1234.567')
    expect(document.querySelector('output')?.textContent).toBe('KES 1234.56')
    tap('.')
    expect(document.querySelector('output')?.textContent).toBe('KES 1234.56')
    tap('Backspace')
    expect(document.querySelector('output')?.textContent).toBe('KES 1234.5')
    expect(document.querySelector('input')).toBeNull()
    expect((screen.getByRole('button', { name: /Next: compare with the till/ }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('shows the count steps as a three-step bar with the current step marked', async () => {
    renderGate()
    await startClosing()
    expect(screen.getByRole('list', { name: 'Closing the till' }).querySelectorAll('li')).toHaveLength(3)
    expect(screen.getByText('Count cash').closest('li')?.getAttribute('aria-current')).toBe('step')
    keys('740')
    tap(/Next: compare with the till/)
    expect(screen.getByText('Check difference').closest('li')?.getAttribute('aria-current')).toBe('step')
    expect(screen.getByText('Count cash').closest('li')?.getAttribute('aria-current')).toBeNull()
  })

  it('needs a count, confirms it, and submits the context shift with the keypad amount', async () => {
    renderGate()
    await startClosing()
    expect((screen.getByRole('button', { name: /Next: compare with the till/ }) as HTMLButtonElement).disabled).toBe(true)
    keys('740')
    tap(/Next: compare with the till/)
    expect(screen.getByTestId('difference').textContent?.replace(/\s/g, ' ')).toBe('− 10')
    expect(screen.getByText('Expected').parentElement?.textContent).toContain('750')
    expect(h.execute).not.toHaveBeenCalled()
    tap('Close till')
    await screen.findByText(/Cash short/)
    expect(h.execute).toHaveBeenCalledTimes(1)
    expect(h.execute.mock.calls[0][0].operation).toBe('close_session')
    expect(h.execute.mock.calls[0][1]).toEqual({ shift: 'SH-1', closing_count: 740 })
  })

  it('sends the exact decimal string when the schema types the count as a string', async () => {
    renderGate(catalogWith('string'))
    await startClosing()
    keys('0.10')
    tap(/Next: compare with the till/)
    tap('Close till')
    await screen.findByText(/Cash short/)
    expect(h.execute.mock.calls[0][1]).toEqual({ shift: 'SH-1', closing_count: '0.10' })
  })

  it('shows no unpaid-cart warning on the difference step, even with a cart on this device, and recount goes back to the count', async () => {
    renderGate()
    await startClosing()
    // The menu stops Close while a sale has lines, so the cart arrives after the count opened.
    h.items = [{ name: 'A' }, { name: 'B' }]
    keys('5')
    tap(/Next: compare with the till/)
    expect(screen.queryByText(/unpaid cart/i)).toBeNull()
    tap('Recount')
    expect(screen.getByRole('heading', { name: 'Count the cash drawer' })).toBeTruthy()
    expect(h.execute).not.toHaveBeenCalled()
  })

  it.each([
    ['-10', '740', /Cash short/, /^− KES 10$/], ['12.5', '762.5', /Cash over/, /^\+ KES 12\.5$/], ['0.00', '750', /Cash matches/, /^KES 0$/],
  ])('shows the server variance %s on the Z report, refetched by the returned reference', async (variance, counted, title, amount) => {
    h.rows.closed_session = [closedRow(variance, counted)]
    renderGate()
    await startClosing()
    keys('1')
    tap(/Next: compare with the till/)
    tap('Close till')
    expect(await screen.findByText(title)).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('variance').textContent).toMatch(amount))
    expect(h.query.mock.calls.find((call) => call[0].name === 'closed_session')?.[1]).toEqual({ name: 'TILL-1' })
    expect(screen.getByText(new RegExp(`counted ${counted.replace('.', '\\.')}\\.`))).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Z report' })).toBeTruthy()
    expect(screen.queryByText(/print/i)).toBeNull()
  })

  it('goes Z report, then Done to till closed, and only Open till invalidates the session gate and returns to Open till', async () => {
    renderGate()
    await startClosing()
    keys('1')
    tap(/Next: compare with the till/)
    tap('Close till')
    await screen.findByTestId('variance')
    expect(invalidated).not.toHaveBeenCalled()
    tap('Done')
    expect(screen.getByRole('heading', { name: 'This till is closed' })).toBeTruthy()
    expect(screen.getByText(/shift ended at/)).toBeTruthy()
    expect(invalidated).not.toHaveBeenCalled()
    h.rows.my_session = []
    h.rows.my_registers = [{ name: 'REG-2', register_name: 'Front', location: 'LOC-1' }]
    tap('Open till')
    await screen.findByRole('heading', { name: 'Open the till' })
    expect(invalidated).toHaveBeenCalledWith({ queryKey: ['session-gate'] })
  })

  it('See Z report from till closed goes back to the Z report', async () => {
    renderGate()
    await startClosing()
    keys('1')
    tap(/Next: compare with the till/)
    tap('Close till')
    await screen.findByTestId('variance')
    tap('Done')
    tap('See Z report')
    expect(screen.getByRole('heading', { name: 'Z report' })).toBeTruthy()
  })

  it('reuses one idempotency key on retry, takes a new one after a refusal or a changed count, and ignores taps in flight', async () => {
    renderGate()
    await startClosing()
    keys('7')
    tap(/Next: compare with the till/)
    let finish: (value: unknown) => void = () => {}
    h.execute.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    tap('Close till')
    tap('Close till')
    expect(h.execute).toHaveBeenCalledTimes(1)
    finish({ status: 'outcome_unknown', operation_ref: 'x', execution_id: 'e', error: { message: 'unknown' } })
    await screen.findByRole('alert')
    h.execute.mockRejectedValueOnce(new Error('network'))
    tap('Close till')
    await waitFor(() => expect(h.execute).toHaveBeenCalledTimes(2))
    h.execute.mockRejectedValueOnce(new UndakitApiError('No open till for this shift', 'x', 422))
    tap('Close till')
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('No open till'))
    h.execute.mockRejectedValueOnce(new Error('network'))
    tap('Close till')
    await waitFor(() => expect(h.execute).toHaveBeenCalledTimes(4))
    const used = h.execute.mock.calls.map((call) => call[2])
    expect(used[1]).toBe(used[0])
    expect(used[2]).toBe(used[0])
    expect(used[3]).not.toBe(used[2])
    tap('Recount')
    keys('1')
    tap(/Next: compare with the till/)
    h.execute.mockRejectedValueOnce(new Error('network'))
    tap('Close till')
    await waitFor(() => expect(h.execute).toHaveBeenCalledTimes(5))
    expect(h.execute.mock.calls[4][2]).not.toBe(used[3])
  })

  it('says plainly when the till belongs to another cashier and keeps the till open', async () => {
    h.execute.mockRejectedValue(new UndakitApiError('This till belongs to another cashier', 'x', 403))
    renderGate()
    await startClosing()
    keys('1')
    tap(/Next: compare with the till/)
    tap('Close till')
    expect((await screen.findByRole('alert')).textContent).toContain('This till belongs to another cashier')
    expect(invalidated).not.toHaveBeenCalled()
  })

  it('shows a plain problem when the pack has no closing operation', async () => {
    renderGate(gateCatalog())
    await screen.findByText('Register body')
    tap('Till menu')
    fireEvent.click(screen.getByRole('menuitem', { name: /Close till and end shift/ }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/not set up/i)
  })

  async function closeWith(catalog: ReturnType<typeof catalogWith>) {
    renderGate(catalog)
    await startClosing()
    keys('1')
    tap(/Next: compare with the till/)
    tap('Close till')
  }

  it.each([
    ['refuses with an error', () => h.execute.mockRejectedValueOnce(new UndakitApiError('This shift is already closed', 'x', 422))],
    ['fails the receipt', () => h.execute.mockResolvedValueOnce({ status: 'failed', operation_ref: 'x', execution_id: 'e', error: { message: 'This shift is already closed' } })],
  ])('falls back once to the plain till close when close_session %s because the shift is already closed', async (_label, refuse) => {
    refuse()
    await closeWith(catalogWith())
    await screen.findByText(/Cash short/)
    expect(h.execute.mock.calls.map((call) => call[0].operation)).toEqual(['close_session', 'close_till'])
    expect(h.execute.mock.calls[1][1]).toEqual({ shift: 'SH-1', closing_count: 1 })
    expect(h.execute.mock.calls[1][2]).not.toBe(h.execute.mock.calls[0][2])
  })

  it('shows the plain engine message when the shift is already closed and no other operation matches', async () => {
    h.execute.mockRejectedValue(new UndakitApiError('This shift is already closed', 'x', 422))
    await closeWith(catalogWith('number', ['closed_session'], ['close_session']))
    expect((await screen.findByRole('alert')).textContent).toContain('This shift is already closed')
    expect(h.execute).toHaveBeenCalledTimes(1)
  })

  it('does not fall back for other refusals', async () => {
    h.execute.mockRejectedValue(new UndakitApiError('No open till for this shift', 'x', 422))
    await closeWith(catalogWith())
    expect((await screen.findByRole('alert')).textContent).toContain('No open till')
    expect(h.execute).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['empty', async () => ({ data: [] })],
    ['forbidden', async () => { throw new UndakitApiError('forbidden', 'x', 403) }],
  ])('for an Administrator with both closed-till queries uses the second when the first is %s', async (_label, first) => {
    h.query.mockImplementation(async (query: { name: string }) => query.name === 'closed_session' ? first() : query.name === 'my_closed_session' ? { data: [closedRow('-10')] } : { data: h.rows[query.name] ?? [] })
    await closeWith(catalogWith('number', ['closed_session', 'my_closed_session']))
    await waitFor(() => expect(screen.getByTestId('variance').textContent).toMatch(/^− KES 10$/))
    const used = h.query.mock.calls.map((call) => call[0].name).filter((name) => name.endsWith('closed_session'))
    expect(used).toEqual(['closed_session', 'my_closed_session'])
    expect(h.query.mock.calls.find((call) => call[0].name === 'my_closed_session')?.[1]).toEqual({ name: 'TILL-1' })
  })

  it('uses a Cashier\'s only closed-till query', async () => {
    h.rows = { my_session: [session], my_closed_session: [closedRow('12.5', '762.5')] }
    await closeWith(catalogWith('number', ['my_closed_session']))
    await waitFor(() => expect(screen.getByTestId('variance').textContent).toMatch(/^\+ KES 12\.5$/))
  })

  it('says the result could not be loaded, with a retry, when no query returns the closed row; the till stays closed', async () => {
    h.rows.closed_session = []
    await closeWith(catalogWith('number', ['closed_session', 'my_closed_session']))
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not load the result/i)
    expect(screen.getByRole('heading', { name: 'Z report' })).toBeTruthy()
    expect(h.execute).toHaveBeenCalledTimes(1)
  })

  it('shows a plain problem when several operations match ambiguously', async () => {
    renderGate(catalogWith('number', ['closed_session'], ['close_till', 'count_till']))
    await screen.findByText('Register body')
    tap('Till menu')
    fireEvent.click(screen.getByRole('menuitem', { name: /Close till and end shift/ }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/not set up/i)
  })
})

const differenceProps = {
  difference_reason: { type: 'string', enum: ['Wrong change given', 'Sale not rung up'] },
  difference_note: { type: 'string' },
  left_in_drawer: { type: 'number' },
}
function catalogWithDifference() {
  const catalog = gateCatalog([gateOperation('close_session', { ...closeFields('number'), ...differenceProps }), gateOperation('close_shift', { register: { type: 'string' } })])
  catalog.published_queries.push({ ...catalog.published_queries[0], name: 'closed_session', allowed_fields: ['name', 'shift', 'expected_cash', 'closing_count', 'variance'], route: '/q/closed_session' })
  return catalog
}
const radio = (name: string) => fireEvent.click(screen.getByRole('radio', { name }))

describe('Close till difference step', () => {
  it('adds a pay-ins row when pay-ins are non-zero, so the breakdown adds up, and hides it when zero', async () => {
    const catalog = catalogWith()
    catalog.published_queries.push({ ...catalog.published_queries[0], name: 'expected_cash', allowed_fields: ['name', 'opening_float', 'cash_sale_total', 'payin_count', 'payin_total', 'expected_cash'] })
    h.rows.expected_cash = [{ name: 'TILL-1', opening_float: '500', cash_sale_total: '300', payin_count: 2, payin_total: '200', expected_cash: '1000' }]
    renderGate(catalog)
    await startClosing()
    keys('1000')
    tap(/Next: compare with the till/)
    expect(await screen.findByText('Pay-ins (2)')).toBeTruthy()
    expect(screen.getByText('Pay-ins (2)').nextElementSibling?.textContent).toBe('+ 200')
    expect(screen.getByText('Expected in the drawer').nextElementSibling?.textContent).toBe('1,000')
  })

  it('hides the pay-ins row when there are none', async () => {
    const catalog = catalogWith()
    catalog.published_queries.push({ ...catalog.published_queries[0], name: 'expected_cash', allowed_fields: ['name', 'opening_float', 'cash_sale_total', 'payin_count', 'payin_total', 'expected_cash'] })
    h.rows.expected_cash = [{ name: 'TILL-1', opening_float: '500', cash_sale_total: '300', payin_count: 0, payin_total: '0', expected_cash: '800' }]
    renderGate(catalog)
    await startClosing()
    keys('800')
    tap(/Next: compare with the till/)
    await screen.findByText('Expected in the drawer')
    expect(screen.queryByText(/Pay-ins/)).toBeNull()
  })

  it('breaks the expected cash down from the expected_cash query behind the cash card, and sends nothing for closing_counts without lines', async () => {
    const catalog = catalogWith()
    catalog.published_queries.push({ ...catalog.published_queries[0], name: 'expected_cash', allowed_fields: ['name', 'opening_float', 'cash_sale_total', 'cash_refund_count', 'cash_refund_total', 'payout_count', 'payout_total', 'expected_cash'] })
    h.rows.expected_cash = [{ name: 'TILL-1', opening_float: '500', cash_sale_total: '300', cash_refund_count: 1, cash_refund_total: '50', payout_count: 0, payout_total: '0', expected_cash: '750' }]
    renderGate(catalog)
    await startClosing()
    keys('700')
    tap(/Next: compare with the till/)
    expect(await screen.findByText('Cash refunds (1)')).toBeTruthy()
    expect(screen.getByText('Opening float').nextElementSibling?.textContent).toBe('500')
    expect(screen.getByText('Cash sales').nextElementSibling?.textContent).toBe('+ 300')
    expect(screen.getByText('Cash refunds (1)').nextElementSibling?.textContent).toBe('− 50')
    expect(screen.getByText('Expected in the drawer').nextElementSibling?.textContent).toBe('750')
    expect(Object.values(h.query.mock.calls.find((call) => call[0].name === 'expected_cash')![1])).toEqual(['TILL-1'])
    expect(screen.getByTestId('difference').textContent).toBe('− 50')
    tap('Close till')
    await waitFor(() => expect(h.execute).toHaveBeenCalledTimes(1))
    expect(h.execute.mock.calls[0][1]).not.toHaveProperty('closing_counts')
  })


  it('asks for a reason over KES 100 from the schema options, and refuses to send without one', async () => {
    renderGate(catalogWithDifference())
    await startClosing()
    keys('350')
    tap(/Next: compare with the till/)
    expect(screen.getAllByRole('radio').map((option) => option.textContent)).toEqual(['Wrong change given', 'Sale not rung up'])
    tap('Close till')
    expect(screen.getByRole('alert').textContent).toBe('Pick a reason before closing.')
    expect(h.execute).not.toHaveBeenCalled()
  })

  it('does not ask for a reason at exactly KES 100, and sends no reason or note when none is entered', async () => {
    renderGate(catalogWithDifference())
    await startClosing()
    keys('650')
    tap(/Next: compare with the till/)
    expect(screen.queryByRole('radiogroup')).toBeNull()
    tap('Close till')
    await waitFor(() => expect(h.execute).toHaveBeenCalledTimes(1))
    expect(h.execute.mock.calls[0][1]).toEqual({ shift: 'SH-1', closing_count: 650, left_in_drawer: 0 })
  })

  it('computes taken out live as counted less left in the drawer, and sends the reason, note and left amount', async () => {
    renderGate(catalogWithDifference())
    await startClosing()
    keys('350')
    tap(/Next: compare with the till/)
    radio('Sale not rung up')
    fireEvent.change(screen.getByLabelText(/What happened/), { target: { value: 'Forgot one tea' } })
    fireEvent.change(screen.getByLabelText('Leave in the drawer for the next shift'), { target: { value: '200' } })
    expect(screen.getByTestId('taken-out').textContent).toMatch(/150\.00/)
    tap('Close till')
    await waitFor(() => expect(h.execute).toHaveBeenCalledTimes(1))
    expect(h.execute.mock.calls[0][1]).toEqual({ shift: 'SH-1', closing_count: 350, difference_reason: 'Sale not rung up', difference_note: 'Forgot one tea', left_in_drawer: 200 })
  })

  it('shows the Engine refusal read from the receipt details on the step', async () => {
    renderGate(catalogWithDifference())
    await startClosing()
    keys('350')
    tap(/Next: compare with the till/)
    radio('Sale not rung up')
    h.execute.mockResolvedValueOnce({ status: 'rejected', operation_ref: closeOk.operation_ref, execution_id: 'ex-2', revision: '1', business_scope: { tenant_id: 't1', kind: 'tenant' },
      error: { type: 'validation', message: 'validation failed', details: [{ type: 'validation', message: 'Pick a reason before closing.', doctype: 'Till Session' }] } })
    tap('Close till')
    expect((await screen.findByRole('alert')).textContent).toBe('Pick a reason before closing.')
    expect(screen.queryByTestId('variance')).toBeNull()
  })
})

describe('Close till closed screen', () => {
  async function closeToClosed(registers: Array<Record<string, unknown>> = []) {
    h.rows.my_registers = registers
    renderGate()
    await startClosing()
    keys('1')
    tap(/Next: compare with the till/)
    tap('Close till')
    await screen.findByTestId('variance')
    tap('Done')
  }

  it('names the closed counter from the register, as the board does', async () => {
    await closeToClosed([{ name: 'REG-2', register_name: 'Front', location: 'LOC-1' }])
    expect(screen.getByRole('heading', { name: 'Front is closed' })).toBeTruthy()
  })

  it('goes to the app home from Back to Sales, after the session gate is invalidated', async () => {
    await closeToClosed()
    tap('Back to Sales')
    await waitFor(() => expect(h.navigate).toHaveBeenCalledWith({ to: '/workspace' }))
    expect(invalidated).toHaveBeenCalledWith({ queryKey: ['session-gate'] })
  })
})

const countsSchema = (declared: boolean): ApplicationCatalog => gateCatalog([gateOperation('close_session', { ...closeFields('number'), ...(declared ? { closing_counts: { type: 'array' } } : {}) })])
function catalogWithSales(declared: boolean) {
  const catalog = countsSchema(declared)
  catalog.published_queries.push({ ...catalog.published_queries[0], name: 'closed_session', allowed_fields: ['name', 'shift', 'expected_cash', 'closing_count', 'variance'], route: '/q/closed_session' })
  catalog.published_queries.push({ ...catalog.published_queries[0], name: 'x_report', allowed_fields: ['status', 'owner', 'sale_count', 'total'], route: '/q/x_report' })
  return catalog
}
const withNotes = { currency: 'KES', currency_precision: 2, denominations: [{ value: '1000', kind: 'note' }, { value: '100', kind: 'note' }] }

describe('Close till note and coin count', () => {
  async function countByNotes(catalog: ApplicationCatalog) {
    h.settings = withNotes
    renderGate(catalog)
    await startClosing()
    fireEvent.change(document.getElementById('close-count-1000')!, { target: { value: '2' } })
    fireEvent.change(document.getElementById('close-count-100')!, { target: { value: '3' } })
    expect(screen.getByRole('group', { name: 'Cash counted by note and coin' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '7' })).toBeNull()
    expect(screen.getByText('KES 2,300.00')).toBeTruthy()
    tap(/Next: compare with the till/)
    tap('Close till')
    await waitFor(() => expect(h.execute).toHaveBeenCalledTimes(1))
  }

  it('sends the table total as the count, and the lines as closing_counts when the schema declares them', async () => {
    await countByNotes(countsSchema(true))
    expect(h.execute.mock.calls[0][1]).toEqual({ shift: 'SH-1', closing_count: 2300, closing_counts: [{ denomination: 1000, quantity: 2 }, { denomination: 100, quantity: 3 }] })
  })

  it('sends only the total when the schema does not declare closing_counts', async () => {
    await countByNotes(countsSchema(false))
    expect(h.execute.mock.calls[0][1]).toEqual({ shift: 'SH-1', closing_count: 2300 })
  })

  it('focuses the 1,000 count when the count step opens, as the board does', async () => {
    h.settings = withNotes
    renderGate(countsSchema(true))
    await startClosing()
    expect(document.activeElement?.id).toBe('close-count-1000')
  })

  it('shows line values without a currency and the total with it', async () => {
    h.settings = withNotes
    renderGate(countsSchema(true))
    await startClosing()
    fireEvent.change(document.getElementById('close-count-1000')!, { target: { value: '2' } })
    expect(screen.getByText('2,000')).toBeTruthy()
    expect(screen.getByText('KES 2,000.00')).toBeTruthy()
  })

  it('keeps the keypad when the till has no denominations', async () => {
    renderGate(countsSchema(true))
    await startClosing()
    expect(screen.queryByRole('group', { name: 'Cash counted by note and coin' })).toBeNull()
    expect(screen.getByRole('button', { name: '7' })).toBeTruthy()
  })
})

describe('Close till sales count in the subtitle', () => {
  it('reads Paid sales from the X report and adds them to the difference subtitle', async () => {
    h.rows.x_report = [{ status: 'Paid', owner: 'ann', sale_count: 40 }, { status: 'Paid', owner: 'bob', sale_count: 24 }, { status: 'Held', owner: 'ann', sale_count: 2 }]
    renderGate(catalogWithSales(true))
    await startClosing()
    keys('1')
    tap(/Next: compare with the till/)
    expect(await screen.findByText(/64 sales/)).toBeTruthy()
    expect(h.query.mock.calls.find((call) => call[0].name === 'x_report')?.[1]).toEqual({ [Object.keys(h.query.mock.calls.find((call) => call[0].name === 'x_report')![1])[0]]: 'TILL-1' })
  })

  it('uses the singular for one sale', async () => {
    h.rows.x_report = [{ status: 'Paid', owner: 'ann', sale_count: 1 }]
    renderGate(catalogWithSales(true))
    await startClosing()
    keys('1')
    tap(/Next: compare with the till/)
    expect(await screen.findByText(/^Shift since .*1 sale/)).toBeTruthy()
  })

  it('leaves the sales count out when no X report query is published', async () => {
    renderGate(countsSchema(true))
    await startClosing()
    keys('1')
    tap(/Next: compare with the till/)
    await screen.findByText('Check the difference')
    expect(screen.getByRole('heading', { name: 'Check the difference' }).nextElementSibling?.textContent).not.toMatch(/sale/)
  })
})
