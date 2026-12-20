// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { withRouter } from '@/test/with-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BusinessCatalogContext } from '@/lib/business-catalog-context'
import { gateCatalog, gateManifest } from './session-gate.fixture'
import { SessionGate } from './SessionGate'

const rows: Record<string, unknown[] | Error> = {}
const executePublishedQuery = vi.fn(async (query: { name: string }) => {
  const value = rows[query.name]
  if (value instanceof Error) throw value
  return { data: value ?? [] }
})
const executePublishedOperation = vi.fn()
vi.mock('@/lib/api/client', () => ({ api: { forBusinessScope: () => ({ executePublishedQuery, executePublishedOperation }) } }))
vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/site-settings')>()),
  useSiteSettings: () => ({ data: { currency: 'KES', currency_precision: 2, denominations: [{ value: '1000', kind: 'note' }, { value: '20', kind: 'coin' }] } }),
}))

const session = { name: 'TILL-1', register: 'REG-2', location: 'LOC-1', cashier: 'ann@example.com', opening_float: '300', expected_cash: '300', creation: '2026-11-06 08:05:00' }
const front = { name: 'REG-2', register_name: 'Front counter', location: 'LOC-1' }
const back = { name: 'REG-3', register_name: 'Back bar', location: 'LOC-2' }

function renderGate(catalog = gateCatalog()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(withRouter(
    <QueryClientProvider client={client}>
      <BusinessCatalogContext.Provider value={catalog}>
        <SessionGate manifest={gateManifest()}>{(chip, actions) => <div><span>Register body</span>{chip}{actions}</div>}</SessionGate>
      </BusinessCatalogContext.Provider>
    </QueryClientProvider>,
  ))
}
const key = (label: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: label }))
const typeFloat = (value: string) => fireEvent.change(screen.getByLabelText('Cash in the drawer'), { target: { value } })
const openTill = () => key(OPEN_LABEL)
const OPEN_LABEL = /^Open till and start selling/

beforeEach(() => { for (const name of Object.keys(rows)) delete rows[name]; executePublishedOperation.mockReset(); executePublishedQuery.mockClear() })
afterEach(cleanup)

describe('SessionGate', () => {
  it('shows a loading state, then the open-till gate with no free-text box when there is no row', async () => {
    rows.my_registers = [front]
    renderGate()
    expect((await screen.findByRole('status')).textContent).toMatch(/checking your till/i)
    expect(await screen.findByRole('heading', { name: 'Open the till' })).toBeTruthy()
    expect(screen.queryByText('Register body')).toBeNull()
    expect(screen.getByLabelText('Cash in the drawer')).toBeTruthy()
  })

  it('opens the till with the only register, the keyed float and its location, then shows the chip', async () => {
    rows.my_registers = [front]
    executePublishedOperation.mockImplementation(async () => { rows.my_session = [session]; return { status: 'completed' } })
    renderGate()
    await screen.findByRole('heading', { name: 'Open the till' })
    typeFloat('300.5')
    openTill()
    await screen.findByText('Register body')
    expect(executePublishedOperation.mock.calls[0][0].operation).toBe('open_session')
    expect(executePublishedOperation.mock.calls[0][1]).toEqual({ register: 'REG-2', location: 'LOC-1', opening_float: 300.5 })
    expect(screen.getByText(/Front counter/)).toBeTruthy()
  })

  it('asks for a register when there are several and shows the operation error inline', async () => {
    rows.my_registers = [front, back]
    executePublishedOperation.mockResolvedValue({ status: 'rejected', error: { message: 'Register already has an open shift' } })
    renderGate()
    await screen.findByRole('button', { name: 'Back bar' })
    expect(screen.queryByRole('button', { name: OPEN_LABEL })).toBeNull()
    key('Back bar')
    typeFloat('5')
    openTill()
    expect((await screen.findByRole('alert')).textContent).toContain('Register already has an open shift')
    expect(executePublishedOperation.mock.calls[0][1]).toEqual({ register: 'REG-3', location: 'LOC-2', opening_float: 5 })
  })

  it('shows an error with retry when the session cannot load', async () => {
    rows.my_session = new Error('offline')
    renderGate()
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not check your till/i)
    rows.my_session = [session]
    key('Try again')
    await waitFor(() => expect(screen.getByText('Register body')).toBeTruthy())
  })

  it('keeps one idempotency key per attempt: ignores taps in flight, reuses it after a network error, renews it when the float changes', async () => {
    rows.my_registers = [front]
    let finish: (value: unknown) => void = () => {}
    executePublishedOperation.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    renderGate()
    await screen.findByRole('heading', { name: 'Open the till' })
    typeFloat('5')
    openTill()
    openTill()
    expect(executePublishedOperation).toHaveBeenCalledTimes(1)
    finish({ status: 'rejected', error: { message: 'Register already has an open shift' } })
    await screen.findByRole('alert')
    executePublishedOperation.mockRejectedValueOnce(new Error('Network error'))
    typeFloat('50')
    openTill()
    expect((await screen.findByRole('alert')).textContent).toContain('Network error')
    executePublishedOperation.mockResolvedValueOnce({ status: 'rejected', error: { message: 'Still open' } })
    openTill()
    await screen.findByText('Still open')
    const keys = executePublishedOperation.mock.calls.map((call) => call[2])
    expect(keys).toHaveLength(3)
    expect(keys[1]).not.toBe(keys[0])
    expect(keys[2]).toBe(keys[1])
  })

  describe('opening payload and the Engine refusal', () => {
    it('sends opening_counts with the counted lines when the open_session schema takes them', async () => {
      rows.my_registers = [front]
      executePublishedOperation.mockResolvedValue({ status: 'completed' })
      renderGate(gateCatalog([], { opening_counts: { type: 'array' } }))
      await screen.findByRole('heading', { name: 'Open the till' })
      fireEvent.click(screen.getByRole('radio', { name: 'Count notes and coins' }))
      fireEvent.change(screen.getByLabelText(/^1,000/), { target: { value: '2' } })
      expect(screen.getByRole('group', { name: 'Opening float by note and coin' }).textContent).toMatch(/Total\s*KES\s?2,000/)
      openTill()
      await waitFor(() => expect(executePublishedOperation).toHaveBeenCalledTimes(1))
      expect(executePublishedOperation.mock.calls[0][1]).toEqual({ register: 'REG-2', location: 'LOC-1', opening_float: 2000, opening_counts: [{ denomination: 1000, quantity: 2 }] })
    })

    it('sends no counts when the schema does not take them, even in count mode', async () => {
      rows.my_registers = [front]
      executePublishedOperation.mockResolvedValue({ status: 'completed' })
      renderGate()
      await screen.findByRole('heading', { name: 'Open the till' })
      fireEvent.click(screen.getByRole('radio', { name: 'Count notes and coins' }))
      fireEvent.change(screen.getByLabelText(/^1,000/), { target: { value: '1' } })
      openTill()
      await waitFor(() => expect(executePublishedOperation).toHaveBeenCalledTimes(1))
      expect(executePublishedOperation.mock.calls[0][1]).toEqual({ register: 'REG-2', location: 'LOC-1', opening_float: 1000 })
    })

    it('shows the Engine refusal for counts that do not add up, as the Engine words it', async () => {
      rows.my_registers = [front]
      executePublishedOperation.mockResolvedValue({ status: 'rejected', error: { message: "Counted notes and coins don't add up to the total." } })
      renderGate(gateCatalog([], { opening_counts: { type: 'array' } }))
      await screen.findByRole('heading', { name: 'Open the till' })
      fireEvent.click(screen.getByRole('radio', { name: 'Count notes and coins' }))
      fireEvent.change(screen.getByLabelText(/^20 /), { target: { value: '3' } })
      openTill()
      expect((await screen.findByRole('alert')).textContent).toContain("Counted notes and coins don't add up to the total.")
    })

    it('asks for a note when the float differs from the last close, and does not send until it has one', async () => {
      rows.my_registers = [front]
      rows.last_close = [{ name: 'TILL-0', cashier: 'mary@example.com', left_in_drawer: '2000', closed_at: '2026-11-17 21:04:00' }]
      executePublishedOperation.mockResolvedValue({ status: 'completed' })
      renderGate(gateCatalog([], { opening_note: { type: 'string' } }))
      await screen.findByRole('heading', { name: 'Open the till' })
      typeFloat('1800')
      expect((await screen.findByRole('alert')).textContent).toMatch(/That.s KES\s200\.00 less than the last till left/)
      openTill()
      expect(screen.getByText('Add a note, or recount until it matches.')).toBeTruthy()
      expect(executePublishedOperation).not.toHaveBeenCalled()
      fireEvent.change(screen.getByLabelText('Note for the owner (needed)'), { target: { value: 'took 200 for change' } })
      openTill()
      await waitFor(() => expect(executePublishedOperation).toHaveBeenCalledTimes(1))
      expect(executePublishedOperation.mock.calls[0][1]).toEqual({ register: 'REG-2', location: 'LOC-1', opening_float: 1800, opening_note: 'took 200 for change' })
    })
  })

  describe('header status and menu', () => {
    it('shows the counter line and the shift chip, with no popover; Close till is in the Till menu', async () => {
      rows.my_session = [session]
      rows.my_registers = [front]
      renderGate()
      expect(await screen.findByText(/Front counter/)).toBeTruthy()
      expect(screen.queryByRole('button', { name: /till details/i })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Till menu' }))
      expect(screen.getByRole('menuitem', { name: /Close till and end shift/ })).toBeTruthy()
    })
  })

  it('shows no difference until an amount is entered', async () => {
    rows.my_registers = [front]
    rows.last_close = [{ name: 'TILL-0', cashier: 'mary@example.com', left_in_drawer: '2000', closed_at: '2026-11-17 21:04:00' }]
    renderGate(gateCatalog([], { opening_note: { type: 'string' } }))
    await screen.findByRole('heading', { name: 'Open the till' })
    await waitFor(() => expect(document.body.textContent).toMatch(/closed this counter/))
    expect(screen.queryByRole('alert')).toBeNull()
    typeFloat('2000')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('hides the left figure and the difference when the last close has no left_in_drawer', async () => {
    rows.my_registers = [front]
    rows.last_close = [{ name: 'TILL-0', cashier: 'mary@example.com', closing_count: '2000', closed_at: '2026-11-17 21:04:00' }]
    executePublishedOperation.mockResolvedValue({ status: 'completed' })
    renderGate(gateCatalog([], { opening_note: { type: 'string' } }))
    await screen.findByRole('heading', { name: 'Open the till' })
    typeFloat('1800')
    expect(screen.queryByText(/closed this counter/)).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    openTill()
    await waitFor(() => expect(executePublishedOperation).toHaveBeenCalledTimes(1))
    expect(executePublishedOperation.mock.calls[0][1]).toEqual({ register: 'REG-2', location: 'LOC-1', opening_float: 1800 })
  })
})
