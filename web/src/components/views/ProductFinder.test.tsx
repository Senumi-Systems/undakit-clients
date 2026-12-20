// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { QueryResult } from '@/generated/engine-v2'
import type { CatalogueRow, CatalogueSource } from '@/lib/till-catalogue'
import type { RegisteredComponentConfig, ViewComponentProps } from './registry'
import ProductFinder from './ProductFinder'
import { recordRecentSales } from '@/lib/till-recent'
import { toast } from '@/components/ui/toast'

const owner = vi.hoisted(() => ({ isAdmin: false }))
vi.mock('@/lib/admin-access', () => ({ useAdminAccess: () => ({ isLoading: false, isAdmin: owner.isAdmin }) }))
const sale = vi.hoisted(() => ({ items: [] as Array<{ product?: string; name?: string; quantity: number }> }))
const freshRows = vi.hoisted(() => ({ last: new Map<string, unknown>() }))
vi.mock('@/lib/cart-store', () => ({
  lineId: (item: { product?: string; name?: string }) => item.product || item.name || '',
  useScopedCart: () => ({ scopeKey: 'test-scope', items: sale.items }),
  useFreshCartRows: (_scope: string, rows: Map<string, unknown>) => { freshRows.last = rows },
}))
vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/site-settings')>()),
  useSiteSettings: () => ({ data: { currency: 'KES' } }),
}))

// Sample words only: the finder is generic, these rows just exercise it.
const rows: CatalogueRow[] = [
  { name: 'P1', item_name: 'Jogoo maize flour', uom: '2 kg', shelf_code: 'JMF2KG', barcode: '6110000015838', price: '160', stock: 74, category: 'Flour', favourite: 2 },
  { name: 'P2', item_name: 'Jogoo wheat flour', uom: '2 kg', shelf_code: 'JWF2KG', barcode: '6110000000002', price: '190', stock: 30, category: 'Flour' },
  { name: 'P3', item_name: 'Pembe wheat flour', uom: '1 kg', shelf_code: 'PWF1KG', barcode: '6110000000003', price: '115', stock: 4, category: 'Flour', favourite: 1 },
  { name: 'P4', item_name: 'Sugar brown', uom: '1 kg', shelf_code: 'SB1KG', barcode: '6110000000004', price: '205', stock: 0, category: 'Sugar' },
  { name: 'P5', item_name: 'Milk fresh', uom: '500 ml', price: '75', stock: 3, category: 'Dairy' },
]

const config: RegisteredComponentConfig = {
  id: 'finder', type: 'product_finder', region: 'main', position: 0, version: 2, source_doctype: 'Item',
  bindings: { title: 'item_name', subtitle: 'uom', shelf_code: 'shelf_code', barcode: 'barcode', price: 'price', stock: 'stock', category: 'category', favourite: 'favourite' },
}

function sourceOf(items: CatalogueRow[]): CatalogueSource {
  return { key: 'test|scope|query|{}', fetchPage: async () => ({ data: items } as unknown as QueryResult) }
}

// Resolves once the device copy has loaded: the first row is findable, then the box is cleared again.
async function renderFinder(overrides: Partial<ViewComponentProps> = {}, items: CatalogueRow[] = rows) {
  const onAction = vi.fn()
  const props = { config, data: { data: [] }, catalogue: sourceOf(items), onAction, ...overrides } as ViewComponentProps
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ProductFinder {...props} /></QueryClientProvider>)
  const input = screen.getByRole('combobox', { name: 'Search products by name, code or barcode' })
  if (overrides.catalogue !== null) {
    const probe = items[0]?.item_name ? String(items[0].item_name).split(' ')[0] : 'probe'
    await waitFor(() => { type(input, probe); expect(options().length).toBeGreaterThan(0) })
    type(input, '')
  }
  return { onAction, input }
}

const options = () => screen.queryAllByRole('option')
const optionTitles = () => options().map((option) => option.textContent ?? '')
const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } })
const press = (input: HTMLElement, key: string) => fireEvent.keyDown(input, { key })

async function typed(input: HTMLElement, value: string, count: number) {
  type(input, value)
  await waitFor(() => expect(options()).toHaveLength(count))
}

// An empty stored list wins over the session copy that earlier tests left behind.
beforeEach(() => { localStorage.setItem('undakit-till-recent-v1:test-scope', '[]'); owner.isAdmin = false; sale.items = []; vi.spyOn(toast, 'show') })
afterEach(() => cleanup())

describe('search box', () => {
  it('is focused when the till opens', async () => {
    const { input } = await renderFinder()
    await waitFor(() => expect(document.activeElement).toBe(input))
  })

  it('shows no results until something is typed', async () => {
    const { input } = await renderFinder()
    await waitFor(() => expect(document.activeElement).toBe(input))
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})

describe('results', () => {
  it('lists matches with the count line and best sellers first', async () => {
    const { input } = await renderFinder()
    await typed(input, 'flour', 3)
    expect(screen.getByText('3 matches · best sellers first')).toBeTruthy()
    expect(optionTitles()[0]).toContain('Jogoo maize flour')
  })

  it.each([
    { name: 'a quantity typed first shows the add count', text: '3 jogoo maize', label: '+3', pill: 'Adds 3' },
    { name: 'no quantity shows a plus', text: 'jogoo maize', label: '+', pill: null },
  ])('$name', async ({ text, label, pill }) => {
    const { input } = await renderFinder()
    await typed(input, text, 1)
    expect(within(options()[0]).getByText(label, { exact: true })).toBeTruthy()
    expect(screen.queryByText(pill ?? 'never shown')).toBe(pill ? screen.getByText(pill) : null)
  })

  it('shows eight results, then "Show 20 more" for the rest', async () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ name: `B${i}`, item_name: `Bread loaf ${i}`, price: '60', stock: 9 }))
    const { input } = await renderFinder({}, many)
    await typed(input, 'bread', 8)
    fireEvent.click(screen.getByRole('button', { name: 'Show 20 more of 30' }))
    expect(options()).toHaveLength(28)
  })

  it('"In stock only" hides out-of-stock items and counts only what is left', async () => {
    const { input } = await renderFinder()
    await typed(input, 'sugar', 1)
    const toggle = screen.getByRole('button', { name: 'In stock only' })
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    await waitFor(() => expect(options()).toHaveLength(0))
    expect(screen.getByText('Nothing called “sugar”')).toBeTruthy()
  })

  it('shows the stock left and amber for low stock, and out of stock in red', async () => {
    const { input } = await renderFinder()
    await typed(input, 'wheat flour', 2)
    expect(screen.getByText('4 left').className).toContain('text-ws-amber-ink')
    await typed(input, 'sugar', 1)
    expect(screen.getByText('Out of stock').className).toContain('text-ws-red-ink')
  })
})

describe('adding', () => {
  it('a tap on a row adds one through the same tap action the grid used', async () => {
    const { input, onAction } = await renderFinder()
    await typed(input, 'milk', 1)
    fireEvent.click(options()[0].querySelector('button') as HTMLElement)
    expect(onAction).toHaveBeenCalledWith('tap', expect.objectContaining({ name: 'P5', product: 'P5', product_name: 'Milk fresh', rate: '75', quantity: 1 }))
  })

  it('Enter adds the highlighted row, clears the box and keeps focus', async () => {
    const { input, onAction } = await renderFinder()
    await typed(input, 'flour', 3)
    press(input, 'ArrowDown')
    expect(options()[1].getAttribute('aria-selected')).toBe('true')
    press(input, 'Enter')
    expect(onAction).toHaveBeenCalledWith('tap', expect.objectContaining({ product: 'P2', quantity: 1 }))
    expect(input).toHaveProperty('value', '')
    expect(document.activeElement).toBe(input)
  })

  it('"/" from outside a field puts the cursor in the search box', async () => {
    const { input } = await renderFinder()
    input.blur()
    fireEvent.keyDown(document.body, { key: '/' })
    expect(document.activeElement).toBe(input)
  })

  it('a result row shows the name, the size in grey after it, and category with shelf code as the detail line', async () => {
    const { input } = await renderFinder()
    await typed(input, 'jogoo maize', 1)
    const row = options()[0]
    expect(row.textContent).toContain('Jogoo maize flour')
    expect(within(row).getByText('2 kg').className).toContain('text-ws-ink-3')
    expect(row.textContent).toContain('Flour · JMF2KG')
  })

  it('a typed quantity goes with the add', async () => {
    const { input, onAction } = await renderFinder()
    await typed(input, '3 jogoo maize', 1)
    press(input, 'Enter')
    expect(onAction).toHaveBeenCalledWith('tap', expect.objectContaining({ product: 'P1', quantity: 3, rate: '160' }))
  })

  it('a scanned barcode adds the exact item, not the best partial match', async () => {
    const { input, onAction } = await renderFinder()
    type(input, '6110000000002')
    press(input, 'Enter')
    expect(onAction).toHaveBeenCalledWith('tap', expect.objectContaining({ product: 'P2' }))
  })

  it('a scanned barcode that matches nothing adds nothing and says so', async () => {
    const { input, onAction } = await renderFinder()
    type(input, '6119999999999')
    press(input, 'Enter')
    expect(onAction).not.toHaveBeenCalled()
    expect(toast.show).toHaveBeenLastCalledWith({ message: 'No item with barcode 6119999999999', durationMs: 1600, tillSurface: 'sale' })
  })

  it('a barcode search names the barcode in the row meta, with no highlight', async () => {
    const { input } = await renderFinder()
    await typed(input, '6110000015838', 1)
    expect(options()[0].textContent).toContain('Barcode 6110000015838')
    expect(options()[0].querySelector('.rounded-\\[3px\\]')).toBeNull()
  })

  it('the filter chips and the In stock only pill reach 44 px on touch', async () => {
    const { input } = await renderFinder()
    expect(screen.getByRole('button', { name: /^Favourites/ }).className).toContain('touch:min-h-11')
    await typed(input, 'sugar', 1)
    expect(screen.getByRole('button', { name: 'In stock only' }).className).toContain('touch:h-11')
  })

  it('an out-of-stock row does not add and says why', async () => {
    const { input, onAction } = await renderFinder()
    await typed(input, 'sugar', 1)
    fireEvent.click(options()[0].querySelector('button') as HTMLElement)
    expect(onAction).not.toHaveBeenCalled()
    expect(toast.show).toHaveBeenLastCalledWith({ message: 'Sugar brown is out of stock', durationMs: 1600, tillSurface: 'sale' })
  })

  it('every add goes through the one toast queue, so a new message replaces the old one', async () => {
    const { input } = await renderFinder()
    await typed(input, 'milk', 1)
    press(input, 'Enter')
    await typed(input, 'sugar', 1)
    press(input, 'Escape')
    await typed(input, 'milk', 1)
    press(input, 'Enter')
    expect(toast.show).toHaveBeenLastCalledWith({ message: 'Added Milk fresh 500 ml', durationMs: 1600, tillSurface: 'sale' })
  })

  it('Escape clears the box', async () => {
    const { input } = await renderFinder()
    await typed(input, 'flour', 3)
    press(input, 'Escape')
    expect(input).toHaveProperty('value', '')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('the camera button is hidden until a scan capability exists', async () => {
    await renderFinder()
    expect(screen.queryByRole('button', { name: 'Scan with camera' })).toBeNull()
  })

  it('shows the camera button where a barcode reader and a camera exist, and opens the scan sheet', async () => {
    // One unknown code is read, so the no-match feedback is raised while the sheet is open.
    let reads = 0
    class Reader { detect() { reads += 1; return Promise.resolve(reads === 1 ? [{ rawValue: '6119999999999' }] : []) } }
    ;(window as unknown as { BarcodeDetector: unknown }).BarcodeDetector = Reader
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: vi.fn(() => Promise.resolve({ getTracks: () => [] })) }, configurable: true })
    try {
      sale.items = [{ product: 'P5', quantity: 2 }, { product: 'P1', quantity: 3 }]
      await renderFinder()
      fireEvent.click(screen.getByRole('button', { name: 'Scan with camera' }))
      expect(screen.getByRole('dialog', { name: 'Scan with camera' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Done · 5 items' })).toBeTruthy()
      await waitFor(() => expect(toast.show).toHaveBeenLastCalledWith({ message: 'No item with barcode 6119999999999', durationMs: 1600, tillSurface: 'scan' }))
      fireEvent.click(screen.getByRole('button', { name: 'Close scanner' }))
      expect(screen.queryByRole('dialog', { name: 'Scan with camera' })).toBeNull()
    } finally {
      delete (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector
      Reflect.deleteProperty(navigator, 'mediaDevices')
    }
  })
})

describe('no match', () => {
  it('offers the likely spelling and runs it on tap', async () => {
    const { input } = await renderFinder()
    await typed(input, 'flaur', 0)
    expect(screen.getByText('Nothing called “flaur”')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Search “flour”' }))
    await waitFor(() => expect(options()).toHaveLength(3))
  })

  it('shows "Add it to the catalogue" to owners only', async () => {
    const { input, onAction } = await renderFinder()
    await typed(input, 'zzzz', 0)
    expect(screen.queryByRole('button', { name: 'Add it to the catalogue' })).toBeNull()
    cleanup()
    owner.isAdmin = true
    const again = await renderFinder()
    await typed(again.input, 'zzzz', 0)
    fireEvent.click(screen.getByRole('button', { name: 'Add it to the catalogue' }))
    expect(again.onAction).toHaveBeenCalledWith('create', { doctype: 'Item' })
    expect(onAction).not.toHaveBeenCalled()
  })

  it('never offers a custom item', async () => {
    const { input } = await renderFinder()
    owner.isAdmin = true
    await typed(input, 'zzzz', 0)
    expect(screen.queryByText(/custom item/i)).toBeNull()
  })
})

describe('the bound items resource', () => {
  it('serves results from the rows it was given when no device copy is bound', async () => {
    const { input } = await renderFinder({ catalogue: null, data: { data: rows } })
    await typed(input, 'flour', 3)
  })
})

describe('browse, with nothing typed', () => {
  const chip = (name: string | RegExp) => screen.getByRole('button', { name })
  const listed = () => screen.getAllByRole('button').map((button) => button.textContent ?? '').filter((text) => /(left|Out of stock)/.test(text))

  it('opens on All, listing every product with the All chip on', async () => {
    await renderFinder()
    expect(chip(/^All/).getAttribute('aria-pressed')).toBe('true')
    expect(listed()).toHaveLength(rows.length)
    // Best sellers first: in stock before out, then by title (no rank resource is bound here).
    expect(listed()[0]).toContain('Jogoo maize flour')
    expect(listed()[rows.length - 1]).toContain('Sugar brown')
  })

  it('lists a large catalogue a page at a time', async () => {
    const many = Array.from({ length: 70 }, (_, i) => ({ name: `B${i}`, item_name: `Bread loaf ${i}`, price: '60', stock: 9 }))
    await renderFinder({}, many)
    expect(listed()).toHaveLength(30)
    fireEvent.click(screen.getByRole('button', { name: 'Show 30 more of 70' }))
    expect(listed()).toHaveLength(60)
  })

  it('a category chip filters the list, and a tap on it again goes back to All', async () => {
    const { onAction } = await renderFinder()
    fireEvent.click(chip(/^Flour/))
    expect(chip(/^Flour/).getAttribute('aria-pressed')).toBe('true')
    expect(listed().map((text) => text.slice(0, 16))).toEqual(['Jogoo maize flou', 'Jogoo wheat flou', 'Pembe wheat flou'])
    fireEvent.click(chip(/^Flour/))
    expect(listed()).toHaveLength(rows.length)
    expect(onAction).not.toHaveBeenCalled()
  })

  it('Favourites shows the tiles in the owner order, with the count in the sale', async () => {
    sale.items = [{ product: 'P1', quantity: 2 }]
    const { onAction } = await renderFinder()
    fireEvent.click(chip(/^Favourites/))
    const tiles = screen.getAllByRole('button', { name: /^Add .*KES/ })
    // Intl puts a no-break space between the currency and the amount; the labels are compared with plain spaces.
    expect(tiles.map((tile) => tile.getAttribute('aria-label')?.replace(/\s/g, ' '))).toEqual(['Add Pembe wheat flour 1 kg, KES 115.00', 'Add Jogoo maize flour 2 kg, KES 160.00'])
    expect(within(tiles[1]).getByText('2')).toBeTruthy()
    expect(screen.getByText(/Favourites are the owner’s 12 fastest sellers/)).toBeTruthy()
    fireEvent.click(tiles[0])
    expect(onAction).toHaveBeenCalledWith('tap', expect.objectContaining({ product: 'P3', quantity: 1 }))
  })

  it('Recent lists what sold on this device', async () => {
    recordRecentSales('test-scope', ['P5'])
    await renderFinder()
    fireEvent.click(chip(/^Recent/))
    expect(listed()).toHaveLength(1)
    expect(screen.getByText('Sold 1 min ago')).toBeTruthy()
  })

  it('shows no Favourites or Recent chip when there are none', async () => {
    await renderFinder({}, rows.map((row) => ({ ...row, favourite: undefined })))
    expect(screen.queryByRole('button', { name: /^Favourites/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Recent/ })).toBeNull()
  })

  it('a search with a chip on only looks inside that chip', async () => {
    const { input } = await renderFinder()
    fireEvent.click(chip(/^Flour/))
    await typed(input, 'wheat', 2)
    expect(optionTitles().join(' ')).not.toContain('Sugar')
    fireEvent.click(chip(/^Sugar/))
    type(input, 'wheat')
    await waitFor(() => expect(options()).toHaveLength(0))
    fireEvent.click(chip(/^Sugar/))
    await waitFor(() => expect(options()).toHaveLength(2))
  })

  it('search over All finds products in every category', async () => {
    const { input } = await renderFinder()
    await typed(input, 'fresh', 1)
    expect(optionTitles()[0]).toContain('Milk fresh')
  })

  it('switching the chip leaves the search box empty and focused', async () => {
    const { input } = await renderFinder()
    fireEvent.click(chip(/^Flour/))
    expect(input).toHaveProperty('value', '')
  })
})

describe('after a sale', () => {
  const milkStatus = () => ({ textContent: vi.mocked(toast.show).mock.lastCall?.[0].message ?? '' })
  const favouriteTile = (name: RegExp) => screen.getByRole('button', { name: new RegExp(`^Add ${name.source}`) })

  it.each([
    { name: 'the sale completes', event: 'undakit:operation-completed' },
    { name: 'New sale is pressed', event: 'undakit:new-sale' },
  ])('clears the last add’s status and count, and the favourite badges, when $name', async ({ event }) => {
    const { input, onAction } = await renderFinder()
    await typed(input, 'milk', 1)
    sale.items = [{ product: 'P1', quantity: 2 }]
    press(input, 'Enter')
    fireEvent.click(screen.getByRole('button', { name: /^Favourites/ }))
    expect(onAction).toHaveBeenCalledWith('tap', expect.objectContaining({ product: 'P5' }))
    expect(milkStatus()?.textContent).toBe('Added Milk fresh 500 ml')
    expect(within(favouriteTile(/Jogoo maize flour/)).getByText('2')).toBeTruthy()

    // The cart is emptied by the sale; the finder reads it on the next render.
    sale.items = []
    act(() => { window.dispatchEvent(new Event(event)) })

    expect(within(favouriteTile(/Jogoo maize flour/)).queryByText('2')).toBeNull()
    expect(document.activeElement).toBe(input)
  })
})

describe('stock resource role', () => {
  // Sample words only. Stock rows for two locations; the till session is at "Main shop".
  const stockBindings = { ...config.bindings, stock_item: 'item', stock_quantity: 'quantity', stock_location: 'location' }
  const stockConfig: RegisteredComponentConfig = { ...config, bindings: stockBindings }
  const stockRows: CatalogueRow[] = [
    { name: 'S1', item: 'P1', location: 'Main shop', quantity: 5 },
    { name: 'S2', item: 'P1', location: 'Main shop', quantity: 7 },
    { name: 'S3', item: 'P1', location: 'Riverside', quantity: 100 },
    { name: 'S4', item: 'P3', location: 'Riverside', quantity: 50 },
    { name: 'S5', item: 'P5', location: 'Main shop', quantity: 3 },
  ]
  const stockSource = (): CatalogueSource => ({ key: `stock-test|${Math.random()}`, fetchPage: async () => ({ data: stockRows } as unknown as QueryResult) })
  const withStock = (overrides: Partial<ViewComponentProps> = {}) => renderFinder({
    config: stockConfig,
    resources: { stock: { kind: 'normal', data: { data: stockRows } } },
    stockCatalogue: stockSource(),
    sessionLocation: 'Main shop',
    ...overrides,
  })

  it('filters the stock rows to the session location and sums them per item', async () => {
    const { input } = await withStock()
    await typed(input, 'jogoo', 2)
    expect(screen.getByText('12 left')).toBeTruthy()
    expect(screen.queryByText('112 left')).toBeNull()
  })

  it('an item with no rows at the session location is out of stock, whatever the items binding says', async () => {
    const { input } = await withStock()
    await typed(input, 'jogoo wheat', 1)
    expect(screen.getByText('Out of stock')).toBeTruthy()
    expect(screen.queryByText('30 left')).toBeNull()
  })

  it('marks low stock amber from the merged value', async () => {
    const { input } = await withStock()
    await typed(input, 'milk', 1)
    expect(screen.getByText('3 left').className).toContain('text-ws-amber-ink')
  })

  it('uses the items binding stock when the stock role is not bound', async () => {
    const { input } = await renderFinder()
    await typed(input, 'jogoo wheat', 1)
    expect(screen.getByText('30 left')).toBeTruthy()
  })

  it("hands the cart each product's current row with the location stock, so lines added earlier see it", async () => {
    await withStock()
    await waitFor(() => expect((freshRows.last.get('P1') as CatalogueRow | undefined)?._till_stock).toBe(12))
  })

  it('shows no stock and does not crash when the session location is missing', async () => {
    const { input } = await withStock({ sessionLocation: null })
    await typed(input, 'jogoo', 2)
    expect(screen.queryByText(/left$/)).toBeNull()
    expect(screen.queryByText('Out of stock')).toBeNull()
  })
})
