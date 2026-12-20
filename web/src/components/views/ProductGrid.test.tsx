// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement, useState } from 'react'
import { resetCartMemory, useCartStore, type CartItem } from '@/lib/cart-store'
import type { RegisteredComponentConfig } from './registry'
import ProductGrid from './ProductGrid'

const KEY = 'test-scope'
const NONE: CartItem[] = []
vi.mock('@/lib/cart-store', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/cart-store')>()
  return {
    ...real,
    useScopedCart: () => {
      const items = real.useCartStore((state) => state.carts[KEY] ?? NONE)
      return { scopeKey: KEY, items, addItem: (item: Partial<CartItem>) => real.useCartStore.getState().addItem(KEY, item) }
    },
  }
})
vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/site-settings')>()),
  useSiteSettings: () => ({ data: { currency: 'KES' } }),
}))

const config = (version = 2): RegisteredComponentConfig => ({
  id: 'grid', type: 'product_grid', region: 'main', position: 0, version,
  bindings: { title: 'item_name', price: 'price', badge: 'stock', image: 'image' },
})
const rows = [
  { name: 'ITM-1', item_name: 'Espresso Beans', price: '120.50', stock: '12.000', image: 'beans.png' },
  { name: 'ITM-2', item_name: 'Mandazi', price: '9007199254740993.10', stock: '0.000' },
  { name: 'ITM-3', item_name: 'Bread', price: '60', stock: '3' },
  { name: 'ITM-4', item_name: 'Unpriced', price: null, stock: '5' },
  { name: 'ITM-5', item_name: 'Tea (6 pack)', price: '5', stock: '1' },
]
const tile = (label: string) => screen.getByRole('button', { name: new RegExp(`^Add ${label}`) })

// Same wiring as the route renderer: a tap adds the context to the scoped cart.
const addToCart = (id: string, context: Record<string, unknown>) => { if (id === 'tap') useCartStore.getState().addItem(KEY, context as Partial<CartItem>) }

function Harness({ extra = {}, onAction = addToCart, version = 2, items = rows }: { extra?: Record<string, unknown>; onAction?: typeof addToCart; version?: number; items?: Array<Record<string, unknown>> }) {
  const [data] = useState({ data: items, ...extra })
  return createElement(ProductGrid, { config: config(version), data, onAction })
}

beforeEach(() => { vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} }) })
afterEach(() => { cleanup(); resetCartMemory(); useCartStore.setState({ carts: {} }); vi.unstubAllGlobals() })

describe('product tiles', () => {
  it('adds one on tap, increments on repeat taps and shows the count, keeping money exact', () => {
    render(<Harness />)
    fireEvent.click(tile('Mandazi'))
    fireEvent.click(tile('Mandazi'))
    expect(useCartStore.getState().carts[KEY]).toMatchObject([{ product: 'ITM-2', product_name: 'Mandazi', rate: '9007199254740993.10', quantity: 2 }])
    expect(tile('Mandazi').querySelector('[data-in-cart]')?.textContent).toBe('2')
    expect(tile('Bread').querySelector('[data-in-cart]')).toBeNull()
  })

  it('warns on out of stock and low stock but still adds', () => {
    render(<Harness />)
    expect(tile('Mandazi').textContent).toContain('Out')
    expect(tile('Bread').textContent).toContain('3 left')
    expect(tile('Espresso Beans').textContent).toContain('12 left')
    expect((tile('Mandazi') as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(tile('Mandazi'))
    expect(useCartStore.getState().carts[KEY]).toHaveLength(1)
  })

  it('cannot add a tile without a valid price', () => {
    render(<Harness />)
    expect((tile('Unpriced') as HTMLButtonElement).disabled).toBe(true)
  })

  it('is at least 96px high with 14px+ names and 16px+ prices', () => {
    render(<Harness />)
    expect(tile('Bread').className).toContain('min-h-24')
    expect(screen.getByText('Bread').className).toContain('text-sm')
    expect(screen.getByText(/60\.00/).className).toContain('text-base')
  })

  it('shows the image, or initials when it is missing or fails to load', () => {
    const { container } = render(<Harness />)
    const image = container.querySelector('img') as HTMLImageElement
    expect(image.getAttribute('src')).toContain('beans.png')
    expect(tile('Bread').textContent).toContain('B')
    expect(screen.getByText('TP')).toBeTruthy()
    fireEvent.error(image)
    expect(container.querySelector('img')).toBeNull()
    expect(tile('Espresso Beans').textContent).toContain('E')
  })

  it.each([
    ['host routing', '/workspace/sell', '/api/files/sites/acme/files/i1.png', '/api/files/sites/acme/files/i1.png'],
    ['path routing, stored rooted path', '/s/acme/workspace/sell', '/api/files/sites/acme/files/i1.png', '/s/acme/api/files/sites/acme/files/i1.png'],
    ['path routing, stored key', '/s/acme/workspace/sell', 'sites/acme/files/i1.png', '/s/acme/api/files/sites/acme/files/i1.png'],
    ['path routing, absolute URL', '/s/acme/workspace/sell', 'https://cdn.example.test/i1.png', 'https://cdn.example.test/i1.png'],
  ])('loads tile images through the tenant prefix: %s', (_name, location, stored, expected) => {
    window.history.pushState({}, '', location)
    const { container } = render(<Harness items={[{ ...rows[0], image: stored }]} />)
    expect(container.querySelector('img')?.getAttribute('src')).toBe(expected)
    window.history.pushState({}, '', '/')
  })

  it('hints at more results when the query has another page', () => {
    render(<Harness extra={{ next_cursor: 'c2' }} />)
    expect(screen.getByText(/Search to see more/)).toBeTruthy()
    cleanup()
    render(createElement(ProductGrid, { config: config(), data: { data: [], next_cursor: 'c2' }, onAction: vi.fn() }))
    expect(screen.queryByText(/Search to see more/)).toBeNull()
  })

  it('owns no search box in a published register but keeps it for document lists', () => {
    const { rerender } = render(<Harness />)
    expect(screen.queryByLabelText('Search products')).toBeNull()
    rerender(<Harness version={1} />)
    expect(screen.getByLabelText('Search products')).toBeTruthy()
  })

  it('explains an empty category and a loading grid', () => {
    const { rerender } = render(createElement(ProductGrid, { config: config(), data: { data: [] }, filterValue: 'PC-9', onAction: vi.fn() }))
    expect(screen.getByText('No items in this category')).toBeTruthy()
    rerender(createElement(ProductGrid, { config: config(), isLoading: true, onAction: vi.fn() }))
    expect(screen.getByRole('status')).toBeTruthy()
  })
})

describe('cart lines follow the loaded products', () => {
  it('a line added at 0 stock takes the current row when the grid loads, so checkout sees the stock', () => {
    useCartStore.getState().addItem(KEY, { name: 'ITM-1', product: 'ITM-1', product_name: 'Espresso Beans', rate: '120.50', quantity: 1, row: { ...rows[0], stock: '0.000' } })
    render(<Harness />)
    expect(useCartStore.getState().carts[KEY]).toMatchObject([{ quantity: 1, rate: '120.50', row: { stock: '12.000' } }])
  })
})
