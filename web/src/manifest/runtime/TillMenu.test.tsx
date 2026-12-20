// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cartScopeKey, resetCartMemory, useCartStore } from '@/lib/cart-store'
import { HeldScreenContext } from '@/components/views/held-screen'
import { toast, TILL_CONFIRM_TOAST_MS } from '@/components/ui/toast'
import { TillMenu, type TillMenuProps } from './TillMenu'

vi.mock('@/lib/business-catalog-context', () => ({ useBusinessCatalog: () => ({ business_scope: { tenant_id: 't1', kind: 'tenant' } }) }))
vi.mock('@/lib/auth-store', () => ({ useAuthStore: (select: (state: unknown) => unknown) => select({ user: { name: 'joseph.k', full_name: 'Joseph K.' } }) }))
vi.mock('@/lib/api/system', () => ({ navigationQueryKey: () => ['navigation', '/s/acme'] }))
vi.mock('@/lib/site-settings', () => ({ formatCurrency: (value: unknown) => `KES ${Number(value).toLocaleString('en-US')}`, resolvePrecision: () => 0, useSiteSettings: () => ({ data: { currency: 'KES' } }) }))
const shift = vi.hoisted(() => ({ totals: undefined as { sales: number; total: number } | undefined, ready: false, load: vi.fn(async (): Promise<{ sales: number; total: number } | null> => null) }))
vi.mock('@/lib/till-shift-sales', () => ({ useShiftTotals: () => ({ totals: shift.totals, ready: shift.ready, load: shift.load }) }))

const key = cartScopeKey('/s/acme', 'joseph.k', { tenant_id: 't1', kind: 'tenant' })
const coffee = { product: 'coffee', product_name: 'Coffee', rate: '120', quantity: 2, amount: 240 }
const handlers = () => ({ onCashInOut: vi.fn(), onRefund: vi.fn(), onCloseTill: vi.fn() })

beforeEach(() => { vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }) })
afterEach(() => { cleanup(); resetCartMemory(); vi.unstubAllGlobals(); vi.restoreAllMocks(); shift.totals = undefined; shift.ready = false })

const held = () => ({ openHeld: vi.fn(), closeSheet: vi.fn() })

function menu(props: Partial<TillMenuProps> = {}, heldControls = held()) {
  const value = { ...handlers(), ...props }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <HeldScreenContext.Provider value={heldControls}>
        <TillMenu since="07:58" cashier="Joseph K." counter="Counter 1" float="float KES 2,000" {...value} />
      </HeldScreenContext.Provider>
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Till menu' }))
  return value
}
const disabled = (element: HTMLElement) => element.getAttribute('aria-disabled') === 'true'
const item = (name: string) => screen.getByRole('menuitem', { name: new RegExp(`^${name}`) })

describe('till menu', () => {
  it('lists the drawn items in the board order, with Close till last under the divider', () => {
    menu()
    const names = screen.getAllByRole('menuitem').map((element) => element.textContent)
    expect(names).toEqual([
      'Cash in or out of the drawerPay-outs, change from the bank',
      'Refund a sale',
      'Hold this saleNothing to hold yet',
      'Held sales (0)None on this till',
      'X reportTotals so far. The shift stays open.',
      'Close till and end shiftCount cash, check, print the Z report',
    ])
    expect(item('Close till and end shift').previousElementSibling?.getAttribute('role')).toBe('separator')
  })

  it('adds the sales count from the Paid totals to the summary', () => {
    shift.totals = { sales: 64, total: 21380 }
    menu()
    expect(screen.getByText('Joseph K. · Counter 1 · 64 sales · float KES 2,000')).toBeTruthy()
  })

  it('X report toasts the Paid total and does not print', async () => {
    const show = vi.spyOn(toast, 'show')
    shift.ready = true
    shift.load.mockResolvedValueOnce({ sales: 64, total: 21380 })
    menu()
    fireEvent.click(item('X report'))
    await waitFor(() => expect(show).toHaveBeenCalled())
    expect(show).toHaveBeenCalledWith({ message: 'X report: KES 21,380 so far. Shift still open.', durationMs: TILL_CONFIRM_TOAST_MS, tillSurface: 'sale' })
  })

  it('X report says plainly when the totals could not be read', async () => {
    const show = vi.spyOn(toast, 'show')
    shift.ready = true
    shift.load.mockResolvedValueOnce(null)
    menu()
    fireEvent.click(item('X report'))
    await waitFor(() => expect(show).toHaveBeenCalled())
    expect(show).toHaveBeenCalledWith({ message: 'Couldn’t load the X report. Check the connection and try again.', durationMs: TILL_CONFIRM_TOAST_MS, tillSurface: 'sale' })
  })

  it('shows the shift summary as the board does', () => {
    menu()
    expect(screen.getByText('Shift open since 07:58')).toBeTruthy()
    expect(screen.getByText('Joseph K. · Counter 1 · float KES 2,000')).toBeTruthy()
  })

  it('opens the held list from Held sales', () => {
    const heldControls = held()
    menu({}, heldControls)
    fireEvent.click(item('Held sales'))
    expect(heldControls.openHeld).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('marks Close till aria-disabled while the sale has lines, with the owner hint, and keeps it last', () => {
    useCartStore.getState().addItem(key, coffee)
    const value = menu()
    const close = item('Close till and end shift')
    expect(disabled(close)).toBe(true)
    expect(within(close).getByText('Finish or hold the open sale first')).toBeTruthy()
    expect(disabled(item('Hold this sale'))).toBe(false)
    fireEvent.click(close)
    expect(value.onCloseTill).not.toHaveBeenCalled()
  })

  it('enables Close till on an empty sale and calls the existing close flow', () => {
    const value = menu()
    const close = item('Close till and end shift')
    expect(disabled(close)).toBe(false)
    expect(within(close).getByText('Count cash, check, print the Z report')).toBeTruthy()
    fireEvent.click(close)
    expect(value.onCloseTill).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('opens cash in or out and refund from their items', () => {
    const value = menu()
    fireEvent.click(item('Cash in or out of the drawer'))
    expect(value.onCashInOut).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Till menu' }))
    fireEvent.click(item('Refund a sale'))
    expect(value.onRefund).toHaveBeenCalledTimes(1)
  })

  it('keeps X report disabled when the Engine publishes no x_report query', () => {
    const value = menu()
    const xReport = item('X report') as HTMLButtonElement
    expect(disabled(xReport)).toBe(true)
    fireEvent.click(xReport)
    expect(value.onCloseTill).not.toHaveBeenCalled()
  })

  it('disables Refund when no return operation is published, and Cash when no handler is given', () => {
    menu({ onRefund: undefined, onCashInOut: undefined })
    expect(disabled(item('Refund a sale'))).toBe(true)
    expect(disabled(item('Cash in or out of the drawer'))).toBe(true)
  })

  it('holds the sale from the menu, which clears the sale', () => {
    useCartStore.getState().addItem(key, coffee)
    menu()
    fireEvent.click(item('Hold this sale'))
    expect(useCartStore.getState().readCart(key)).toEqual([])
  })

  it('closes on Escape', () => {
    menu()
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
  })
})
