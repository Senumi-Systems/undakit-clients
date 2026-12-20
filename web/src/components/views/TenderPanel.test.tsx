// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cartScopeKey, resetCartMemory, useCartStore, type CartItem } from '@/lib/cart-store'
import { UndakitApiError } from '@/lib/api/client'
import { navigationQueryKey } from '@/lib/api/system'
import { resetReceiptMemory } from '@/lib/receipt-store'
import { useSaleNumberStore } from '@/lib/till-numbers'
import TenderPanel from './TenderPanel'

const h = vi.hoisted(() => ({
  items: [] as CartItem[],
  post: vi.fn(),
  postEnvelope: vi.fn(),
  get: vi.fn(),
  execute: vi.fn(),
  lookup: vi.fn(),
  accounts: vi.fn(),
}))

vi.mock('@/lib/api/print', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/print')>()),
  listPrintFormats: async () => [{ name: 'sale_receipt', target: { operation: 'mod~cap~record' }, paper: 'thermal_80', columns: 48, formats: ['text', 'html', 'pdf'] }],
  fetchPrintHtml: async () => '<p>printed receipt</p>',
}))
vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/site-settings')>()),
  useSiteSettings: () => ({ data: { currency: 'KES', currency_precision: 0 } }),
}))
vi.mock('@/lib/auth-store', () => ({ useAuthStore: (select: (state: unknown) => unknown) => select({ user: { name: 'cashier@example.com' } }) }))
vi.mock('@/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/client')>()
  return { ...actual, api: { ...actual.api, post: h.post, postEnvelope: h.postEnvelope, get: h.get, forBusinessScope: () => ({ executePublishedOperation: h.execute, lookupPublishedOperation: h.lookup }) } }
})
vi.mock('@/lib/business-catalog-context', () => ({ useBusinessCatalog: () => catalog }))
vi.mock('@/lib/api/resources', () => ({ fetchList: h.accounts }))

const ref = 'mod~cap~record'
const beginRef = 'pos.core~pos.checkout~begin_payment_sale'
const settleRef = 'pos.core~pos.checkout~settle_payment_sale'
const operation = {
  operation_ref: ref, operation: 'record', input_schema: { id: 'in', version: 1 },
  presentation: { title: 'Record', line_entry: { lines_path: 'items', lookup_query: 'q', lookup_input: 'term', item_map: { item: 'name', unit_price: 'price' }, quantity_field: 'quantity' } },
  payment: { source_doctype: 'Sale', lines_field: 'payments', reference_field: 'reference', amount_field: 'amount', currency_field: 'currency', settles_at_till: ['Cash'] },
}
const beginOperation = { operation_ref: beginRef, operation: 'begin_payment_sale', input_schema: { id: 'begin-in', version: 1 }, presentation: { title: 'Start payment Sale' } }
const settleOperation = {
  operation_ref: settleRef, operation: 'settle_payment_sale', input_schema: { id: 'settle-in', version: 1 },
  presentation: { title: 'Settle payment Sale' },
  payment: { source_doctype: 'Sale', lines_field: 'payments', reference_field: 'reference', amount_field: 'amount', currency_field: 'currency', settles_at_till: ['Cash'] },
}
const schema = {
  type: 'object',
  properties: {
    register: { type: 'string' }, till_session: { type: 'string' }, currency: { type: 'string' },
    items: { type: 'array', items: { type: 'object', properties: { item: { type: 'string' }, quantity: { type: 'number' }, unit_price: { type: 'number' } } } },
    payments: { type: 'array', items: { type: 'object', properties: { method: { type: 'string' }, amount: { type: 'number' }, currency: { type: 'string' }, reference: { type: 'string' } } } },
  },
}
let catalog = { business_scope: { tenant_id: 't1', kind: 'tenant' as const }, published_operations: [operation, beginOperation, settleOperation], schemas: [
  { ref: { id: 'in', version: 1 }, schema }, { ref: { id: 'begin-in', version: 1 }, schema }, { ref: { id: 'settle-in', version: 1 }, schema },
] }
const manualSchema = JSON.parse(JSON.stringify(schema))
Object.assign(manualSchema.properties.payments.items.properties, { payment_account: { type: 'string' }, verification: { type: 'string' } })
const manualCatalog = { ...catalog, schemas: [{ ref: { id: 'in', version: 1 }, schema: manualSchema }] }
const till = { name: 'PA-1', account_name: 'Shop Till', account_type: 'Till', number: '123456', currency: 'KES', enabled: 1, register: null }
const paybill = { name: 'PA-2', account_name: 'Shop Paybill', account_type: 'Paybill', number: '247247', account_reference: 'SHOP-01', currency: 'KES', enabled: 1, register: null }
const resources = { session: { kind: 'normal', data: { data: [{ name: 'TS-1', register: 'R1' }] } } }

function panel(methods = 'literal:Cash') {
  const config = {
    id: 'tender', type: 'tender_panel', version: 2, region: 'side', position: 1,
    bindings: { submit_operation_ref: ref, begin_payment_operation_ref: beginRef, settle_payment_operation_ref: settleRef, methods, quick_cash: 'literal:50,100,200,500,1000' },
    context: { register: 'session.register', till_session: 'session.name' },
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><TenderPanel config={config} resources={resources} onAction={vi.fn()} /></QueryClientProvider>)
}
const scope = () => cartScopeKey(navigationQueryKey()[1], 'cashier@example.com', catalog.business_scope)
const cartItems = () => useCartStore.getState().carts[scope()] ?? []
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const type = (digits: string) => fireEvent.change(screen.getByLabelText(/^(Cash received|Amount)$/), { target: { value: digits } })
const complete = () => screen.getByRole('button', { name: /^(Complete|Confirm)/ })
const exact = () => { tap('Exact'); fireEvent.click(complete()) }

describe('tender panel', () => {
  beforeEach(() => {
    catalog = manualCatalog
    h.accounts.mockResolvedValue({ data: [till], meta: { doctype: 'Payment Account', total: 1 } })
    localStorage.clear(); sessionStorage.clear()
    resetCartMemory(); resetReceiptMemory()
    h.items = [{ name: 'ITEM-1', product: 'ITEM-1', quantity: 2, rate: '865', amount: 1730, row: { name: 'ITEM-1', price: '865' } }]
    useCartStore.setState({ carts: { [scope()]: h.items } })
    // The Engine replays the same intent for the same Idempotency-Key.
    const ids = new Map<string, string>()
    h.post.mockImplementation(async (_path: string, _body: unknown, _params: unknown, headers: Record<string, string>) => {
      await new Promise((r) => setTimeout(r, 15))
      const key = headers['Idempotency-Key']
      if (!ids.has(key)) ids.set(key, `pi_${ids.size + 1}`)
      return { id: ids.get(key), provider: 'cash', state: 'confirmed' }
    })
    h.execute.mockImplementation(async (op: { operation_ref: string }) => ({ status: 'completed', output: { reference: op.operation_ref === beginRef ? 'SALE-PENDING-1' : 'SALE-1', total: 1730 } }))
    h.lookup.mockRejectedValue(new UndakitApiError('missing', 'module.operation_receipt_not_found', 404))
  })
  afterEach(() => {
    cleanup()
    // clearAllMocks keeps queued mockXOnce results, which would answer a call from the next test.
    for (const fn of [h.post, h.postEnvelope, h.get, h.execute, h.lookup, h.accounts]) fn.mockReset()
    vi.clearAllMocks()
  })

  it('shows the total, Exact and the next notes above it, and says what is short when confirmed early', () => {
    panel()
    for (const chip of ['Exact', /1,750/, /1,800/, /2,000/]) expect(screen.getByRole('button', { name: chip })).toBeTruthy()
    // One method is no choice: the switch is not drawn and the cash form stands alone.
    expect(screen.queryByRole('group', { name: 'Payment method' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Card' })).toBeNull()
    fireEvent.click(complete())
    expect(screen.getByRole('alert').textContent).toMatch(/That’s .*1,730 short of the total/)
    expect(h.execute).not.toHaveBeenCalled()
    type('1000')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByLabelText('Cash received')).toBeTruthy()
  })

  it('takes the cash amount from the field and confirms it with Enter', async () => {
    panel()
    type('1800')
    fireEvent.keyDown(screen.getByLabelText('Cash received'), { key: 'Enter' })
    await screen.findByText(/^Paid/)
    expect(h.execute.mock.calls[0][1].payments).toEqual([{ method: 'Cash', amount: 1730, currency: 'KES' }])
  })

  it('shows change due for cash over the total and sends only the applied amount once on a double tap', async () => {
    panel()
    tap(/2,000/)
    expect((screen.getByLabelText('Cash received') as HTMLInputElement).value).toMatch(/^2,?000$/)
    expect(screen.getByTestId('tender-change').textContent).toMatch(/270/)
    fireEvent.click(complete())
    fireEvent.click(complete())
    await screen.findByText(/^Paid/)
    expect(h.execute).toHaveBeenCalledTimes(1)
    const [, input, key] = h.execute.mock.calls[0]
    expect(input).toEqual({
      items: [{ item: 'ITEM-1', unit_price: 865, quantity: 2 }],
      payments: [{ method: 'Cash', amount: 1730, currency: 'KES' }],
      currency: 'KES', register: 'R1', till_session: 'TS-1',
    })
    expect(h.post).not.toHaveBeenCalled()
    expect(key).toBeTruthy()
    expect(screen.getByTestId('tender-change').textContent).toMatch(/270/)
    expect(cartItems()).toEqual([])
    tap('New sale')
    expect(screen.getByLabelText('Cash received')).toBeTruthy()
  })

  it('starts the next sale on New sale: clears, refocuses the scan field and tells the layout', async () => {
    const field = document.createElement('div'); field.setAttribute('data-component-type', 'scanner_input')
    const input = document.createElement('input'); field.appendChild(input); document.body.appendChild(field)
    const closed = vi.fn(); window.addEventListener('undakit:new-sale', closed)
    panel()
    exact()
    await screen.findByText(/^Paid/)
    expect(screen.getByRole('button', { name: 'New sale' })).toBeTruthy()
    tap('New sale')
    expect(cartItems()).toEqual([])
    expect(closed).toHaveBeenCalled()
    expect(screen.getByLabelText('Cash received')).toBeTruthy()
    window.removeEventListener('undakit:new-sale', closed); field.remove()
  })

  it('starts a new cart with the item when a scan or tile tap arrives while the receipt is showing', async () => {
    panel()
    exact()
    await screen.findByText(/^Paid/)
    act(() => useCartStore.getState().addItem(scope(), { name: 'ITEM-2', product: 'ITEM-2', rate: '50' }))
    expect(screen.queryByText(/^Paid/)).toBeNull()
    expect(cartItems()).toHaveLength(1)
    expect(cartItems()[0]).toMatchObject({ product: 'ITEM-2', quantity: 1 })
    expect(screen.getByLabelText('Cash received')).toBeTruthy()
  })

  it('retries an unconfirmed attempt with the same idempotency key', async () => {
    h.execute.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    panel()
    exact()
    expect((await screen.findByRole('alert')).textContent).toMatch(/not confirmed/)
    fireEvent.click(complete())
    await screen.findByText(/^Paid/)
    expect(h.lookup).toHaveBeenCalledTimes(1)
    expect(h.execute.mock.calls[1][2]).toBe(h.execute.mock.calls[0][2])
    expect(h.post).not.toHaveBeenCalled()
  })

  it('shows Engine refusals in plain words and keeps the cart', async () => {
    h.execute.mockRejectedValueOnce(new UndakitApiError('Till is not open', 'conflict', 409))
    panel()
    exact()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Till is not open.*cart is kept/))
    expect(cartItems()).toHaveLength(1)
    expect(complete()).toHaveProperty('disabled', false)
  })

  it('takes F2 for cash and F3 for mobile money only while the view offers mobile money', async () => {
    panel('literal:Cash,Mobile Money')
    await screen.findByRole('button', { name: 'Mobile Money' })
    fireEvent.keyDown(window, { key: 'F3' })
    expect(screen.getByTestId('manual-payment')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'F2' })
    expect(screen.queryByTestId('manual-payment')).toBeNull()
    expect(screen.getByRole('button', { name: 'Cash' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('ignores F3 when the view does not offer mobile money', () => {
    panel()
    fireEvent.keyDown(window, { key: 'F3' })
    expect(screen.queryByTestId('manual-payment')).toBeNull()
    expect(screen.getByLabelText('Cash received')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Mobile Money' })).toBeNull()
  })

  describe('mobile money (manual)', () => {
    const withAccounts = (...rows: unknown[]) => h.accounts.mockResolvedValue({ data: rows, meta: { doctype: 'Payment Account', total: rows.length } })
    const mobile = () => screen.findByRole('button', { name: 'Mobile Money' })
    const pickMobile = async () => { fireEvent.click(await mobile()) }
    const codeField = () => screen.getByLabelText('Confirmation code') as HTMLInputElement
    const enter = (code: string) => fireEvent.change(codeField(), { target: { value: code } })
    const intentBody = (at = 0) => h.post.mock.calls[at][1]

    it('keeps a cash-only view cash-only and never asks for accounts', async () => {
      panel()
      await waitFor(() => expect(screen.getByLabelText('Cash received')).toBeTruthy())
      expect(screen.queryByRole('group', { name: 'Payment method' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Mobile Money' })).toBeNull()
      expect(h.accounts).not.toHaveBeenCalled()
    })

    it.each([
      ['there is no account', []],
      ['every account is disabled', [{ ...till, enabled: 0 }]],
      ['the only account belongs to another register', [{ ...till, register: 'R9' }]],
    ])('hides Mobile Money and the method switch when %s', async (_name, rows) => {
      withAccounts(...rows)
      panel('literal:Cash,Mobile Money')
      await waitFor(() => expect(h.accounts).toHaveBeenCalled())
      expect(screen.queryByRole('button', { name: 'Mobile Money' })).toBeNull()
      expect(screen.queryByRole('group', { name: 'Payment method' })).toBeNull()
      expect(screen.getByLabelText('Cash received')).toBeTruthy()
    })

    it('shows the method switch again once an account exists', async () => {
      panel('literal:Cash,Mobile Money')
      expect(await mobile()).toBeTruthy()
      expect(screen.getByRole('group', { name: 'Payment method' })).toBeTruthy()
    })

    it('hides Mobile Money when the pack publishes no manual fields, even with accounts', async () => {
      catalog = { ...manualCatalog, schemas: [{ ref: { id: 'in', version: 1 }, schema }] }
      withAccounts(till)
      panel('literal:Cash,Mobile Money')
      expect(screen.queryByRole('button', { name: 'Mobile Money' })).toBeNull()
      expect(screen.queryByRole('group', { name: 'Payment method' })).toBeNull()
      expect(h.accounts).not.toHaveBeenCalled()
    })

    it('asks the Engine for enabled accounts only', async () => {
      panel('literal:Cash,Mobile Money')
      await mobile()
      expect(h.accounts).toHaveBeenCalledWith('Payment Account', expect.objectContaining({ filters: JSON.stringify([['enabled', '=', 1]]) }))
    })

    it.each([
      ['a till', [till], ['Pay to Till 123456']],
      ['a till and a paybill', [till, paybill], ['Pay to Till 123456', 'Pay to Paybill 247247, account SHOP-01']],
    ])('shows where to pay for %s with large targets', async (_name, rows, labels) => {
      withAccounts(...rows)
      panel('literal:Cash,Mobile Money')
      await pickMobile()
      for (const label of labels) expect(screen.getByText(label).closest('button, label, output, p')).toBeTruthy()
      expect(codeField().className).toMatch(/\bh-(14|16)\b/)
      expect(codeField().getAttribute('autocapitalize')).toBe('characters')
      expect(screen.getByRole('button', { name: 'Mobile Money' }).className).toMatch(/\bh-16\b/)
      if (rows.length > 1) for (const radio of screen.getAllByRole('radio')) expect(radio.closest('label')?.className).toMatch(/\bmin-h-12\b/)
    })

    it('needs the confirmation code before it takes a payment', async () => {
      panel('literal:Cash,Mobile Money')
      await pickMobile()
      expect(screen.queryByRole('button', { name: 'Exact' })).toBeNull()
      expect((screen.getByLabelText('Amount') as HTMLInputElement).value).toMatch(/^1,?730$/)
      expect(complete()).toHaveProperty('disabled', true)
      enter('qwe 123')
      expect(codeField().value).toBe('QWE123')
      expect(complete()).toHaveProperty('disabled', false)
    })

    it('pays a whole sale with mobile money: manual intent first, then the sale line', async () => {
      withAccounts(till, paybill)
      panel('literal:Cash,Mobile Money')
      await pickMobile()
      fireEvent.click(screen.getByRole('radio', { name: /Paybill 247247/ }))
      enter('QWE123')
      fireEvent.click(complete())
      await screen.findByText(/^Paid/)
      expect(intentBody()).toEqual({ provider: 'manual', amount: '1730', currency: 'KES', source_doctype: 'Sale', source_id: 'SALE-PENDING-1', operation_ref: settleRef, payment_account: 'PA-2', reference: 'QWE123' })
      expect(h.post.mock.calls[0][3]['Idempotency-Key']).toBeTruthy()
      expect(h.execute.mock.calls[1][1].payments).toEqual([
        { method: 'Mobile Money', amount: 1730, currency: 'KES', reference: 'pi_1', payment_account: 'PA-2', verification: 'manually_recorded' },
      ])
      expect(screen.queryByTestId('tender-change')).toBeNull()
      expect(screen.queryByText(/QWE123/)).toBeNull()
    })

    it('does not treat an amount above the total as change for mobile money', async () => {
      panel('literal:Cash,Mobile Money')
      await pickMobile()
      enter('OVER99'); type('2000')
      expect(screen.queryByTestId('tender-change')).toBeNull()
      expect(screen.queryByRole('button', { name: /1,750/ })).toBeNull()
      fireEvent.click(complete())
      await screen.findByText(/^Paid/)
      expect(intentBody()).toMatchObject({ amount: '1730' })
    })

    it.each([
      ['a duplicate code', 'this payment reference was already recorded'],
      ['a disabled account', 'payment account is disabled'],
      ['the wrong currency', 'payment currency does not match the account currency'],
    ])('shows the Engine refusal for %s inline, keeps the cart and takes a corrected code', async (_name, message) => {
      h.post.mockRejectedValueOnce(new UndakitApiError(message, 'validation', 400))
      panel('literal:Cash,Mobile Money')
      await pickMobile()
      enter('DUP123')
      fireEvent.click(complete())
      await waitFor(() => expect(screen.getByRole('alert').textContent).toContain(message))
      expect(screen.getByTestId('manual-payment').contains(screen.getByRole('alert'))).toBe(true)
      expect(codeField().getAttribute('aria-invalid')).toBe('true')
      expect(h.execute.mock.calls.some((call) => call[0].operation_ref === settleRef)).toBe(false)
      expect(cartItems()).toHaveLength(1)
      expect(codeField().value).toBe('DUP123')
      enter('NEW456')
      fireEvent.click(complete())
      await screen.findByText(/^Paid/)
      expect(intentBody(1)).toMatchObject({ reference: 'NEW456' })
    })

    it('sends a new intent key for the next sale even with the same code, so the Engine can refuse the duplicate', async () => {
      panel('literal:Cash,Mobile Money')
      await pickMobile(); enter('REUSE1'); fireEvent.click(complete())
      await screen.findByText(/^Paid/)
      tap('New sale')
      act(() => useCartStore.getState().addItem(scope(), { name: 'ITEM-1', product: 'ITEM-1', rate: '865' }))
      act(() => useCartStore.getState().addItem(scope(), { name: 'ITEM-1', product: 'ITEM-1', rate: '865' }))
      await pickMobile(); enter('REUSE1'); fireEvent.click(complete())
      // Settle the second sale before asserting: a flow still in flight would reach the shared mocks during the next test.
      await screen.findByText(/^Paid/)
      expect(h.post).toHaveBeenCalledTimes(2)
      expect(h.post.mock.calls[1][3]['Idempotency-Key']).not.toBe(h.post.mock.calls[0][3]['Idempotency-Key'])
    })

    it('replays the same intent after a lost answer, and after a refused sale, so the code is not burned', async () => {
      h.execute.mockImplementationOnce(async () => ({ status: 'completed', output: { reference: 'SALE-PENDING-1', total: 1730 } }))
      h.execute.mockRejectedValueOnce(new TypeError('Failed to fetch'))
      h.execute.mockRejectedValueOnce(new UndakitApiError('Till is not open', 'conflict', 409))
      panel('literal:Cash,Mobile Money')
      await pickMobile()
      enter('SAFE12')
      fireEvent.click(complete())
      expect((await screen.findByRole('alert')).textContent).toMatch(/not confirmed/)
      fireEvent.click(complete())
      await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Till is not open/))
      fireEvent.click(complete())
      await screen.findByText(/^Paid/)
      const keys = h.post.mock.calls.map((call) => call[3]['Idempotency-Key'])
      expect(keys).toHaveLength(3)
      expect(new Set(keys).size).toBe(1)
    })
  })

  describe('mobile money STK', () => {
    const withAccounts = (...rows: unknown[]) => h.accounts.mockResolvedValue({ data: rows, meta: { doctype: 'Payment Account', total: rows.length } })
    const pickSTK = async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Mobile Money' }))
      fireEvent.click(screen.getByRole('radio', { name: 'Prompt customer by phone (STK)' }))
    }

    beforeEach(() => withAccounts(till, paybill))

    it('requires a Kenyan phone number before sending an STK prompt', async () => {
      panel('literal:Cash,Mobile Money')
      await pickSTK()
      expect(screen.getByLabelText('Customer phone number')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Send M-Pesa prompt' })).toHaveProperty('disabled', true)
      fireEvent.change(screen.getByLabelText('Customer phone number'), { target: { value: '254712345678' } })
      expect(screen.getByRole('button', { name: 'Send M-Pesa prompt' })).toHaveProperty('disabled', false)
    })

    it('holds the Sale while pending or unknown and checks the same intent until confirmed', async () => {
      h.post
        .mockResolvedValueOnce({ id: 'pi_stk', provider: 'daraja', state: 'pending' })
        .mockResolvedValueOnce({ id: 'pi_stk', provider: 'daraja', state: 'unknown' })
        .mockResolvedValueOnce({ id: 'pi_stk', provider: 'daraja', state: 'confirmed' })
      useSaleNumberStore.getState().setCurrent(scope(), 'SALE-00088')
      panel('literal:Cash,Mobile Money')
      await pickSTK()
      fireEvent.click(screen.getByRole('radio', { name: /Paybill 247247/ }))
      fireEvent.change(screen.getByLabelText('Customer phone number'), { target: { value: '254712345678' } })

      fireEvent.click(screen.getByRole('button', { name: 'Send M-Pesa prompt' }))
      expect(await screen.findByText(/Waiting for the customer/)).toBeTruthy()
      expect(h.execute.mock.calls.some((call) => call[0].operation_ref === settleRef)).toBe(false)
      expect(screen.getByRole('button', { name: 'Check payment' })).toHaveProperty('disabled', false)

      fireEvent.click(screen.getByRole('button', { name: 'Check payment' }))
      expect(await screen.findByText(/uncertain/i)).toBeTruthy()
      expect(h.execute.mock.calls.some((call) => call[0].operation_ref === settleRef)).toBe(false)

      fireEvent.click(screen.getByRole('button', { name: 'Check payment' }))
      await screen.findByText(/^Paid/)
      const body = h.post.mock.calls[0][1]
      expect(body).toMatchObject({
        provider: 'daraja', source_doctype: 'Sale', source_id: 'SALE-PENDING-1',
        payment_method_id: 'PA-2', contact: '254712345678',
      })
      expect(body).not.toHaveProperty('destination_number')
      expect(body).not.toHaveProperty('payment_account')
      expect(h.post).toHaveBeenCalledTimes(3)
      const keys = h.post.mock.calls.map((call) => call[3]['Idempotency-Key'])
      expect(new Set(keys).size).toBe(1)
      expect(h.execute.mock.calls[1][1].payments).toEqual([{
        method: 'Mobile Money', amount: 1730, currency: 'KES', reference: 'pi_stk',
        payment_account: 'PA-2', verification: 'provider_confirmed',
      }])
      expect(JSON.stringify(h.execute.mock.calls[1][1])).not.toContain('254712345678')
      expect(JSON.stringify(h.execute.mock.calls[1][1])).not.toContain('collection_mode')
    })

    it('uses a new key after the service confirms an STK attempt failed', async () => {
      h.post
        .mockResolvedValueOnce({ id: 'pi_stk_failed', provider: 'daraja', state: 'failed', failure_reason: 'Customer cancelled' })
        .mockResolvedValueOnce({ id: 'pi_stk_retry', provider: 'daraja', state: 'confirmed' })
      panel('literal:Cash,Mobile Money')
      await pickSTK()
      fireEvent.change(screen.getByLabelText('Customer phone number'), { target: { value: '254712345678' } })
      fireEvent.click(screen.getByRole('button', { name: 'Send M-Pesa prompt' }))
      expect((await screen.findByRole('alert')).textContent).toMatch(/Customer cancelled/)
      fireEvent.click(screen.getByRole('button', { name: 'Send M-Pesa prompt' }))
      await screen.findByText(/^Paid/)
      expect(h.post.mock.calls[1][3]['Idempotency-Key']).not.toBe(h.post.mock.calls[0][3]['Idempotency-Key'])
    })

    it('restores an unresolved STK attempt after reload and checks it with the same payload and key', async () => {
      h.post
        .mockResolvedValueOnce({ id: 'pi_stk_restore', provider: 'daraja', state: 'pending' })
        .mockResolvedValueOnce({ id: 'pi_stk_restore', provider: 'daraja', state: 'confirmed' })
      useSaleNumberStore.getState().setCurrent(scope(), 'SALE-00089')
      panel('literal:Cash,Mobile Money')
      await pickSTK()
      fireEvent.change(screen.getByLabelText('Customer phone number'), { target: { value: '254712345678' } })
      fireEvent.click(screen.getByRole('button', { name: 'Send M-Pesa prompt' }))
      await screen.findByText(/Waiting for the customer/)
      const firstBody = h.post.mock.calls[0][1]
      const firstKey = h.post.mock.calls[0][3]['Idempotency-Key']

      cleanup()
      panel('literal:Cash,Mobile Money')
      expect(await screen.findByLabelText('Customer phone number')).toHaveProperty('value', '254712345678')
      expect(screen.getByRole('button', { name: 'Check payment' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Check payment' }))
      await screen.findByText(/^Paid/)
      expect(h.post).toHaveBeenCalledTimes(2)
      expect(h.post.mock.calls[1][1]).toEqual(firstBody)
      expect(h.post.mock.calls[1][3]['Idempotency-Key']).toBe(firstKey)
    })
  })

  describe('mobile money payment links', () => {
    const pickLink = async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Mobile Money' }))
      fireEvent.click(screen.getByRole('radio', { name: 'Create shareable payment link' }))
    }

    beforeEach(() => {
      h.accounts.mockResolvedValue({ data: [paybill], meta: { doctype: 'Payment Account', total: 1 } })
      useSaleNumberStore.getState().setCurrent(scope(), 'SALE-00091')
    })

    it('shows the created URL and keeps the Sale open until Undakit reports confirmation', async () => {
      h.postEnvelope.mockResolvedValue({
        data: { id: 'pi_link_1', provider: 'daraja', state: 'created', payment_link_id: 'plink_1', payment_link_expires_at: '2026-12-15T10:00:00Z' },
        payment_url: 'https://pay.undakit.example/l/plink_1',
      })
      h.get.mockResolvedValue({ id: 'pi_link_1', provider: 'daraja', state: 'confirmed' })
      panel('literal:Cash,Mobile Money')
      await pickLink()
      fireEvent.click(screen.getByRole('button', { name: 'Create payment link' }))

      expect(await screen.findByText(/Payment link created/)).toBeTruthy()
      expect(screen.getByRole('link', { name: 'https://pay.undakit.example/l/plink_1' })).toBeTruthy()
      expect(screen.getByText('For: Sale SALE-PENDING-1')).toBeTruthy()
      expect(h.postEnvelope).toHaveBeenCalledWith('/api/v1/payments/links', expect.objectContaining({
        provider: 'daraja', amount: '1730', currency: 'KES', source_doctype: 'Sale', source_id: 'SALE-PENDING-1',
        operation_ref: settleRef, payment_method_id: 'PA-2', purpose: 'Sale SALE-PENDING-1',
      }), undefined, { 'Idempotency-Key': expect.stringMatching(/:payment-link$/) })
      expect(h.execute.mock.calls.some((call) => call[0].operation_ref === settleRef)).toBe(false)

      fireEvent.click(screen.getByRole('button', { name: 'Check payment' }))
      await screen.findByText(/^Paid/)
      expect(h.get).toHaveBeenCalledWith('/api/v1/payments/pi_link_1')
      expect(h.execute.mock.calls[1][1].payments).toEqual([{
        method: 'Mobile Money', amount: 1730, currency: 'KES', reference: 'pi_link_1',
        payment_account: 'PA-2', verification: 'provider_confirmed',
      }])
    })

    it('keeps the created link idempotency key through pending status refresh', async () => {
      h.postEnvelope.mockResolvedValue({ data: { id: 'pi_link_2', provider: 'daraja', state: 'created' }, payment_url: 'https://pay.undakit.example/l/2' })
      h.get.mockResolvedValue({ id: 'pi_link_2', provider: 'daraja', state: 'pending' })
      panel('literal:Cash,Mobile Money')
      await pickLink()
      fireEvent.click(screen.getByRole('button', { name: 'Create payment link' }))
      await screen.findByText(/Payment link created/)
      fireEvent.click(screen.getByRole('button', { name: 'Check payment' }))
      await screen.findByText(/Payment is still in progress/)
      expect(h.execute.mock.calls.some((call) => call[0].operation_ref === settleRef)).toBe(false)
      expect(h.postEnvelope).toHaveBeenCalledTimes(1)
      expect(h.postEnvelope.mock.calls[0][3]['Idempotency-Key']).toMatch(/:payment-link$/)
    })
  })
})
