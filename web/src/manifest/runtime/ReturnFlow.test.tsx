// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BusinessCatalogContext } from '@/lib/business-catalog-context'
import { toast, TILL_CONFIRM_TOAST_MS } from '@/components/ui/toast'
import { gateManifest } from './session-gate.fixture'
import { receiptLines, reasons, returnsCatalog } from './returns.fixture'
import { SessionGate } from './SessionGate'

const h = vi.hoisted(() => ({ rows: {} as Record<string, unknown[]>, query: vi.fn(), execute: vi.fn() }))
vi.mock('@/lib/cart-store', () => ({ useScopedCart: () => ({ items: [], held: [], scopeKey: '' }) }))
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: { forBusinessScope: () => ({ executePublishedQuery: h.query, executePublishedOperation: h.execute }) },
}))
vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/site-settings')>()),
  useSiteSettings: () => ({ data: { currency: 'KES', currency_precision: 2 } }),
}))

const session = { name: 'TILL-1', shift: 'SH-1', register: 'REG-2', location: 'LOC-1', expected_cash: '750' }
const done = { status: 'completed', operation_ref: 'desk.core~desk.drawer~return_items', execution_id: 'ex-9', output: { reference: 'S-0428', refund: '39.98' } }
const refused = (details: unknown, message = 'Validation failed') => ({ status: 'conflict', operation_ref: 'x', execution_id: 'ex-0', error: { type: 'VALIDATION_FAILED', message, details } })
const approvalDetails = { errors: [{ type: 'VALIDATION_FAILED', message: 'Needs owner approval (coming soon)' }] }
let invalidated: ReturnType<typeof vi.spyOn>

function renderRegister(catalog = returnsCatalog()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  invalidated = vi.spyOn(client, 'invalidateQueries')
  return render(<QueryClientProvider client={client}><BusinessCatalogContext.Provider value={catalog}>
    <SessionGate manifest={gateManifest()}>{(chip, menu, shift) => <div><span>Register body</span>{chip}{menu}{shift}</div>}</SessionGate>
  </BusinessCatalogContext.Provider></QueryClientProvider>)
}
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
/** Refund is in the till menu, as drawn: open the ⋯ menu, then Refund a sale. */
const openRefund = () => { tap('Till menu'); fireEvent.click(screen.getByRole('menuitem', { name: /^Refund a sale/ })) }
const receiptField = () => screen.getByLabelText('Receipt number or scan the receipt')
async function findSale(reference = 'S-0427') {
  await screen.findByText('Register body')
  openRefund()
  fireEvent.change(receiptField(), { target: { value: reference } })
  return screen.findByRole('checkbox', { name: /Bar/ })
}
/** Bar is ticked by hand: the first line (Foo) is ticked by default, as the board draws it. */
async function chooseBar() {
  await findSale()
  fireEvent.click(screen.getByRole('checkbox', { name: /Foo/ }))
  fireEvent.click(screen.getByRole('checkbox', { name: /Bar/ }))
}
const refund = (amount = 'KES\\s*39\\.98') => tap(new RegExp(`^Refund ${amount} in cash$`))

beforeEach(() => {
  h.rows = {
    my_session: [session], receipt_lines: receiptLines,
    refund_lookup: [{ name: 'S-0427', creation: '2020-01-02 11:52:00', customer: 'Grace Wanjiku', total: '39.98', status: 'Paid' }],
    sale_payments: [{ name: 'P-1', method: 'Cash', amount: '39.98' }],
    item_search: [{ name: 'IT-1', item_name: 'Foo', price: '0.10' }, { name: 'IT-2', item_name: 'Bar', price: '19.99' }],
  }
  h.query.mockReset().mockImplementation(async (query: { name: string }, input: Record<string, unknown>) => {
    if (query.name === 'refund_lookup') return { data: (h.rows.refund_lookup as Array<Record<string, unknown>>).filter((sale) => sale.name === input.receipt) }
    return { data: h.rows[query.name] ?? [] }
  })
  h.execute.mockReset().mockResolvedValue(done)
})
afterEach(cleanup)

describe('Refund screen', () => {
  it('finds the sale as you type and shows its time, payment method and customer', async () => {
    renderRegister()
    await findSale()
    expect(screen.getByText('S-0427')).toBeTruthy()
    expect(screen.getByText('2020-01-02 11:52 · Cash · Grace Wanjiku')).toBeTruthy()
    expect(h.query).toHaveBeenCalledWith(expect.objectContaining({ name: 'refund_lookup' }), { location: 'LOC-1', receipt: 'S-0427' }, undefined, 25)
    expect(h.query).toHaveBeenCalledWith(expect.objectContaining({ name: 'sale_payments' }), { sale: 'S-0427' }, undefined, 25)
  })

  it('says so when no sale has that number at this shop', async () => {
    renderRegister()
    await screen.findByText('Register body')
    openRefund()
    fireEvent.change(receiptField(), { target: { value: 'S-9999' } })
    expect(await screen.findByText(/No sale with that number at this shop/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Refund/ })).toBeNull()
  })

  it('lists the lines still to return, ticked, with quantity and amount, and hides lines with nothing left', async () => {
    renderRegister()
    await findSale()
    const bar = screen.getByRole('checkbox', { name: '2 × Bar' })
    expect((bar as HTMLInputElement).checked).toBe(false)
    expect(screen.getByRole('checkbox', { name: '3 × Foo' })).toBeTruthy()
    expect(screen.queryByText(/IT-3/)).toBeNull()
    expect(within(bar.closest('div')!).getByText(/39\.98/)).toBeTruthy()
  })

  it('shows the reason chips from the published enum, none chosen', async () => {
    renderRegister()
    await findSale()
    const group = screen.getByRole('radiogroup', { name: 'Why' })
    expect(within(group).getAllByRole('radio').map((chip) => chip.textContent)).toEqual(reasons)
    expect(within(group).getAllByRole('radio').filter((chip) => chip.getAttribute('aria-checked') === 'true')).toEqual([])
  })

  it('asks the cashier why before refunding', async () => {
    renderRegister()
    await chooseBar()
    refund()
    expect((await screen.findByRole('alert')).textContent).toBe('Choose why the items came back.')
    expect(h.execute).not.toHaveBeenCalled()
  })

  it('refunds the ticked lines in cash for exactly the total, with the chosen reason and no restock flag when unpublished', async () => {
    renderRegister()
    await chooseBar()
    fireEvent.click(screen.getByRole('radio', { name: 'Wrong item' }))
    expect(screen.queryByRole('checkbox', { name: /Put the items back in stock/ })).toBeNull()
    refund()
    await screen.findByText('Register body')
    expect(h.execute).toHaveBeenCalledWith(expect.objectContaining({ operation: 'return_items' }), {
      register: 'REG-2', location: 'LOC-1', till_session: 'TILL-1', return_of: 'S-0427', reason: 'Wrong item',
      items: [{ item: 'IT-2', unit_price: 19.99, quantity: 2 }], payments: [{ method: 'Cash', amount: 39.98 }],
    }, expect.any(String))
    expect(h.query).toHaveBeenCalledWith(expect.objectContaining({ name: 'receipt_lines' }), { receipt: 'S-0427' }, undefined, 25)
    expect(invalidated).toHaveBeenCalledWith({ queryKey: ['session-gate'] })
  })

  it('shows the restock box only when the schema publishes it, and sends it only then', async () => {
    renderRegister(returnsCatalog(1, true))
    await chooseBar()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Put the items back in stock' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Damaged' }))
    refund()
    await screen.findByText('Register body')
    expect(h.execute.mock.calls[0][1]).toMatchObject({ restock: true, reason: 'Damaged' })
  })

  it('tells the cashier to tick a line before refunding', async () => {
    renderRegister()
    await findSale()
    fireEvent.click(screen.getByRole('checkbox', { name: /Foo/ }))
    tap('Refund')
    expect((await screen.findByRole('alert')).textContent).toBe('Tick at least one item.')
    expect(h.execute).not.toHaveBeenCalled()
  })

  it('shows the Engine refusal in its own words, as the board shows a refusal', async () => {
    h.execute.mockReset().mockResolvedValue(refused(approvalDetails))
    renderRegister()
    await chooseBar()
    fireEvent.click(screen.getByRole('radio', { name: 'Other' }))
    refund()
    expect((await screen.findByRole('alert')).textContent).toBe('Needs owner approval (coming soon)')
    expect(screen.getByRole('button', { name: /Refund KES/ })).toBeTruthy()
  })

  it('shows the success toast on the till step, for the cash refunded', async () => {
    const show = vi.spyOn(toast, 'show')
    renderRegister()
    await chooseBar()
    fireEvent.click(screen.getByRole('radio', { name: 'Changed their mind' }))
    refund()
    await screen.findByText('Register body')
    expect(show).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/^Refunded .*39\.98\. Give the cash from the drawer\.$/), durationMs: TILL_CONFIRM_TOAST_MS, tillSurface: 'step' }))
    show.mockRestore()
  })

  it('goes back to the sale from the back button', async () => {
    renderRegister()
    await findSale()
    tap('Back to the sale')
    expect(screen.queryByRole('heading', { name: 'Refund a sale' })).toBeNull()
  })
})
