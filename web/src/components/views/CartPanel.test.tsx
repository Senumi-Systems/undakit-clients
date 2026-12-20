import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CartItem } from '@/lib/cart-store'
import CartPanel, { QuantityKeypad } from './CartPanel'

const cart = vi.hoisted(() => ({ items: [] as CartItem[], lastAdded: '', precision: undefined as number | undefined }))

vi.mock('@/lib/cart-store', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/cart-store')>()),
  useScopedCart: () => ({
    items: cart.items, lastAdded: cart.lastAdded, held: [], holdCart: vi.fn(), recallHeld: vi.fn(), deleteHeld: vi.fn(), renameHeld: vi.fn(), increment: vi.fn(), decrement: vi.fn(), setQuantity: vi.fn(),
    removeLine: vi.fn(), voidLast: vi.fn(), clearCart: vi.fn(),
  }),
}))
vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/site-settings')>()),
  useSiteSettings: () => ({ data: { currency: 'KES', currency_precision: cart.precision } }),
}))
// The sheet portals into document.body, which does not exist when rendering to a string.
vi.mock('@/components/ui/sheet', () => ({
  Sheet: ({ children }: { children: React.ReactNode }) => <div data-sheet>{children}</div>,
  SheetContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SheetHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SheetTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
  SheetDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
}))

const line = (product: string, quantity: number, rate: number): CartItem => ({ product, product_name: product, quantity, rate, amount: quantity * rate })

describe('cart panel', () => {
  beforeEach(() => { cart.items = []; cart.lastAdded = ''; cart.precision = undefined })

  it('shows the scan prompt when empty', () => {
    expect(renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><CartPanel /></QueryClientProvider>)).toContain('Scan or tap a product to start.')
  })

  it('renders each line with its steps, remove, an exact line total and the unit price, with no Void or Clear row', () => {
    cart.items = [line('Coffee', 3, 0.1), line('Tea', 1, 3), line('Cake', 2, 5.25)]
    cart.lastAdded = 'Tea'
    const html = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><CartPanel /></QueryClientProvider>)
    for (const label of ['One less', 'One more', 'Remove Coffee', 'Quantity of Coffee: 3']) expect(html).toContain(`aria-label="${label}`)
    expect(html).toContain('role="group" aria-label="Quantity of Coffee"')
    expect(html).toContain('KES')
    expect(html).toContain('0.30')
    expect(html).toContain('KES')
    expect(html).toContain('Walk-in customer')
    expect(html).not.toContain('text-3xl')
    expect(html.match(/aria-current="true"/g)).toHaveLength(1)
    expect(html).not.toContain('Void last')
    expect(html).not.toContain('Clear')
  })
})

describe('cart panel money', () => {
  beforeEach(() => { cart.items = []; cart.lastAdded = ''; cart.precision = undefined })

  it('formats rates, line totals and the total with the tenant currency precision from exact decimals', () => {
    cart.precision = 0
    cart.items = [{ product: 'Tent', product_name: 'Tent', quantity: 3, rate: '490', amount: 1470 }]
    const html = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><CartPanel /></QueryClientProvider>)
    expect(html.match(/KES\s1,470(?![.\d])/g)).toHaveLength(1)
    expect(html).toContain('KES\u00a0490 each')
    expect(html).not.toContain('1,470.00')
  })

  it('offers hold and the held list, even when the cart is empty', () => {
    const html = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><CartPanel /></QueryClientProvider>)
    expect(html).toContain('Held (0)')
    expect(html).toContain('Hold')
  })
})

describe('sale header and lines as drawn', () => {
  beforeEach(() => { cart.items = []; cart.lastAdded = ''; cart.precision = undefined })
  const render = () => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><CartPanel /></QueryClientProvider>)

  it('orders the header: sale number, Hold, Held, then the walk-in customer', () => {
    const html = render()
    const at = ['New sale', 'Hold', 'Held (0)', 'Walk-in customer'].map((text) => html.indexOf(text))
    expect(at.every((index) => index >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  })

  it('keeps Hold focusable and dimmed on an empty sale, and the customer button not interactive', () => {
    const html = render()
    expect(html).toMatch(/aria-disabled="true"[^>]*>Hold</)
    expect(html).not.toMatch(/disabled=""[^>]*>Hold</)
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Walk-in customer/)
  })

  it('shows the chevron close in the header only where the phone sheet is (hidden in the desktop aside)', () => {
    const html = render()
    expect(html).toMatch(/aria-label="Close sale"[^>]*class="[^"]*@min-\[861px\]\/app:hidden/)
  })

  it.each([
    { name: 'flags a line that asks for more than the stock', quantity: 7, stock: 6, flagged: true },
    { name: 'does not flag a line the stock covers', quantity: 6, stock: 6, flagged: false },
    { name: 'does not flag a line whose stock is not tracked', quantity: 9, stock: null, flagged: false },
  ])('$name', ({ quantity, stock, flagged }) => {
    cart.items = [{ product: 'Milk', product_name: 'Milk', quantity, rate: 2, amount: quantity * 2, row: { _till_stock: stock } }]
    const html = render()
    expect(html.includes('Only 6 in stock. Lower the quantity, or count stock first.')).toBe(flagged)
  })

  it('wraps a long line name instead of truncating it', () => {
    cart.items = [line('Brookside full cream milk 500 ml', 1, 2)]
    expect(render()).toMatch(/break-words[^"]*">Brookside full cream milk 500 ml</)
  })
})

describe('quantity keypad', () => {
  it('offers every digit, a decimal point and backspace as large keys with the current quantity shown', () => {
    const html = renderToStaticMarkup(<QuantityKeypad title="Coffee" current={2.5} onSet={vi.fn()} onClose={vi.fn()} />)
    for (const key of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', 'Backspace']) expect(html).toContain(`aria-label="${key}"`)
    expect(html.match(/h-14/g)).toHaveLength(12)
    expect(html).toContain('2.5')
    expect(html).toContain('Done')
  })
})
