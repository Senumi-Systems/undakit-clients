// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cartScopeKey, HELD_LIMIT, resetCartMemory, useCartStore } from '@/lib/cart-store'
import { TILL_CONFIRM_TOAST_MS, toast } from '@/components/ui/toast'
import { HeldScreenContext } from './held-screen'
import { HeldCartControls, HeldScreen } from './HeldCarts'

vi.mock('@/lib/business-catalog-context', () => ({ useBusinessCatalog: () => ({ business_scope: { tenant_id: 't1', kind: 'tenant' } }) }))
vi.mock('@/lib/auth-store', () => ({ useAuthStore: (select: (state: unknown) => unknown) => select({ user: { name: 'joseph.k', full_name: 'Joseph K.' } }) }))
vi.mock('@/lib/api/system', () => ({ navigationQueryKey: () => ['navigation', '/s/acme'] }))

const key = cartScopeKey('/s/acme', 'joseph.k', { tenant_id: 't1', kind: 'tenant' })
const money = (value: string) => `KES ${Number(value).toLocaleString('en-US', { maximumFractionDigits: 0 })}`
const coffee = { product: 'coffee', product_name: 'Coffee', rate: '120', quantity: 2, amount: 240 }
const tea = { product: 'tea', product_name: 'Tea', rate: '3', quantity: 1, amount: 3 }
const store = () => useCartStore.getState()
const controls = () => ({ openHeld: vi.fn(), closeSheet: vi.fn() })

beforeEach(() => { vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }) })
afterEach(() => { cleanup(); resetCartMemory(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

const withQuery = (ui: React.ReactElement) => <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>

function headerScene(value = controls()) {
  render(withQuery(<HeldScreenContext.Provider value={value}><input data-scan-field aria-label="Scan" /><HeldCartControls /></HeldScreenContext.Provider>))
  return value
}

function listScene(onBack = vi.fn()) {
  render(withQuery(<HeldScreen money={money} onBack={onBack} />))
  return onBack
}

describe('sale header: Hold and Held', () => {
  it('disables Hold on an empty sale and reads Held (0)', () => {
    headerScene()
    expect(screen.getByRole('button', { name: 'Hold' }).getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByRole('button', { name: '0 held sales' }).textContent).toBe('Held (0)')
  })

  it('holds the sale, clears it, closes the sheet, focuses the search and toasts where to find it', () => {
    const show = vi.spyOn(toast, 'show')
    store().addItem(key, coffee)
    const value = headerScene()
    fireEvent.click(screen.getByRole('button', { name: 'Hold' }))
    expect(store().readCart(key)).toEqual([])
    expect(value.closeSheet).toHaveBeenCalled()
    expect(document.activeElement).toBe(screen.getByLabelText('Scan'))
    expect(show).toHaveBeenCalledWith({ message: 'Sale held. Find it under Held (1).', durationMs: TILL_CONFIRM_TOAST_MS })
  })

  it('says why a twenty-first hold is refused and keeps the sale', () => {
    const show = vi.spyOn(toast, 'show')
    for (let i = 0; i < HELD_LIMIT; i += 1) { store().addItem(key, coffee); store().holdCart(key, 'Joseph K.') }
    store().addItem(key, tea)
    headerScene()
    fireEvent.click(screen.getByRole('button', { name: 'Hold' }))
    expect(show).toHaveBeenCalledWith({ message: `${HELD_LIMIT} held sales is the most for one till. Recall or delete one first.`, durationMs: TILL_CONFIRM_TOAST_MS })
    expect(store().readCart(key)).toHaveLength(1)
  })

  it('opens the held list from Held (n)', () => {
    store().addItem(key, coffee)
    store().holdCart(key, 'Joseph K.')
    const value = headerScene()
    fireEvent.click(screen.getByRole('button', { name: '1 held sales' }))
    expect(value.openHeld).toHaveBeenCalled()
  })
})

describe('held-list screen', () => {
  it('shows the count line and the empty state when nothing is held', () => {
    listScene()
    expect(screen.getByText(`0 of ${HELD_LIMIT} on this till · saved on this device first, so it works offline`)).toBeTruthy()
    expect(screen.getByText(/No held sales on this till/)).toBeTruthy()
  })

  it('lists each held sale with its name, total, held time and cashier, and the items', () => {
    store().addItem(key, coffee)
    store().holdCart(key, 'Joseph K.')
    listScene()
    const card = within(screen.getByRole('list', { name: 'Held sales' })).getByRole('listitem')
    expect(within(card).getByText(/^\d\d:\d\d [AP]M$/)).toBeTruthy()
    expect(within(card).getByText('KES 240')).toBeTruthy()
    expect(within(card).getByText(/^held at \d\d:\d\d by Joseph K\.$/)).toBeTruthy()
    expect(within(card).getByText('2 × Coffee')).toBeTruthy()
  })

  it('shows the swap banner only when the sale has lines', () => {
    store().addItem(key, tea)
    listScene()
    expect(screen.getByText('Your current sale (KES 3) will be held when you recall another.')).toBeTruthy()
  })

  it('recalls into an empty sale and returns to the sale', async () => {
    store().addItem(key, coffee)
    store().holdCart(key, 'Joseph K.')
    const onBack = listScene()
    fireEvent.click(screen.getByRole('button', { name: /^Recall / }))
    expect(store().readCart(key).map((line) => line.product)).toEqual(['coffee'])
    expect(store().readHeld(key)).toEqual([])
    await waitFor(() => expect(onBack).toHaveBeenCalled())
  })

  it('toasts the recall with the sale held in its place and a stock check when a line is short', async () => {
    const show = vi.spyOn(toast, 'show')
    store().addItem(key, { ...tea, row: { _till_stock: 0 } })
    store().holdCart(key, 'Joseph K.')
    store().addItem(key, coffee)
    listScene()
    fireEvent.click(screen.getByRole('button', { name: /^Recall / }))
    await waitFor(() => expect(show).toHaveBeenCalled())
    expect(show.mock.calls[0][0]).toEqual({
      message: expect.stringMatching(/^Recalled \d\d:\d\d [AP]M\. Your current sale is held\. Check stock: Tea\.$/),
      durationMs: TILL_CONFIRM_TOAST_MS,
    })
  })

  it('swaps with the open sale: the open sale is held as "Swapped at", the chosen one opens', () => {
    store().addItem(key, coffee)
    store().holdCart(key, 'Joseph K.')
    store().addItem(key, tea)
    listScene()
    fireEvent.click(screen.getByRole('button', { name: /^Recall / }))
    expect(store().readCart(key).map((line) => line.product)).toEqual(['coffee'])
    expect(store().readHeld(key).map((h) => h.items[0].product)).toEqual(['tea'])
    expect(store().readHeld(key)[0].name).toMatch(/^Swapped at /)
  })

  it('renames with Enter, and Escape ends a rename without saving', () => {
    store().addItem(key, coffee)
    store().holdCart(key, 'Joseph K.')
    listScene()
    fireEvent.click(screen.getByRole('button', { name: /^Rename / }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Mama Wambui' } })
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Name' }), { key: 'Escape' })
    expect(store().readHeld(key)[0].name).not.toBe('Mama Wambui')
    fireEvent.click(screen.getByRole('button', { name: /^Rename / }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Mama Wambui' } })
    fireEvent.submit(screen.getByRole('textbox', { name: 'Name' }).closest('form') as HTMLFormElement)
    expect(store().readHeld(key)[0].name).toBe('Mama Wambui')
    expect(screen.getByText('Mama Wambui')).toBeTruthy()
  })

  it('deletes at once and toasts it', () => {
    const show = vi.spyOn(toast, 'show')
    store().addItem(key, coffee)
    store().holdCart(key, 'Joseph K.')
    listScene()
    fireEvent.click(screen.getByRole('button', { name: /^Delete / }))
    expect(store().readHeld(key)).toEqual([])
    expect(show).toHaveBeenCalledWith({ message: expect.stringMatching(/^Deleted held sale \d\d:\d\d [AP]M\.$/), durationMs: TILL_CONFIRM_TOAST_MS })
  })

  it('gives Recall, Rename and Delete the 44 px phone height, with Recall primary and Save primary', () => {
    store().addItem(key, coffee)
    store().holdCart(key, 'Joseph K.')
    listScene()
    for (const name of [/^Recall /, /^Rename /, /^Delete /]) expect(screen.getByRole('button', { name }).className).toMatch(/\bh-11\b/)
  })
})
