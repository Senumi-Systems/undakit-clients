import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Camera } from 'lucide-react'
import type { ViewComponentProps } from './registry'
import { Button } from '@/components/ui/button'
import { TILL_FINDER_TOAST_MS, toast } from '@/components/ui/toast'
import { Input } from '@/components/ui/input'
import { useAdminAccess } from '@/lib/admin-access'
import { lineId, useFreshCartRows, useScopedCart } from '@/lib/cart-store'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { useTillCatalogue } from '@/lib/use-till-catalogue'
import { useTillNames } from '@/lib/till-names'
import type { CatalogueRow } from '@/lib/till-catalogue'
import { NEW_SALE_EVENT } from '@/lib/receipt-store'
import { readRecentSales, RECENT_LIMIT } from '@/lib/till-recent'
import {
  ALL_PRODUCTS, categoryGroups, categoryLabels, favouriteProducts, productFromRow, productsInFilter, rankPositions, recentProducts, searchBindingsFrom, titleParts,
  type Product, type ProductBindings, type TillFilter,
} from '@/lib/till-product'
import { buildCatalogueIndex, normalizeText, searchCatalogue, splitQuantity } from '@/lib/till-search'
import { TILL_STOCK_FIELD, withLocationStock } from '@/lib/till-stock'
import { cn } from '@/lib/utils'
import { cameraScanSupported } from '@/lib/barcode-camera'
import { ProductFinderBrowse } from './ProductFinderBrowse'
import { ProductFinderFilters } from './ProductFinderFilters'
import { ProductRow } from './ProductFinderRow'
import ProductScanSheet, { type ScanOutcome } from './ProductScanSheet'

/** Results shown before "Show 20 more". */
const FIRST_PAGE = 8
const MORE_PAGE = 20
/** Favourite tiles on the till. */
const FAVOURITE_TILES = 12
const BARCODE = /^\d{5,}$/

/**
 * The till's product finder: one always-focused search box over the device copy of the catalogue.
 * Typing shows ranked results (word, code or barcode, quantity first); with nothing typed it lists
 * every product. The chips above narrow both to favourites, recent sales or one category. Every add goes through the 'tap'
 * action the grid used, so cart and tender are unchanged.
 */
export default function ProductFinder(props: ViewComponentProps) {
  const { config, data, resources, catalogue: source = null, stockCatalogue = null, sessionLocation = null, onAction, disabled } = props
  const configBindings = useMemo(() => (config.bindings ?? {}) as ProductBindings, [config.bindings])
  const { data: settings } = useSiteSettings()
  const currency = settings?.currency || 'KES'
  const cart = useScopedCart()
  const { isAdmin } = useAdminAccess()
  const stored = useTillCatalogue(source)
  // The device copy serves search once it has loaded; until then the bound items resource does.
  const rows = useMemo<CatalogueRow[]>(() => {
    if (stored.updatedAt !== null) return stored.items
    return Array.isArray(data?.data) ? data.data as CatalogueRow[] : []
  }, [stored.items, stored.updatedAt, data])
  // A bound stock role replaces the items' own stock: its rows are summed per item at the till's location, from the same device-copy rule.
  const stockBound = Boolean(resources && 'stock' in resources)
  const stockStored = useTillCatalogue(stockCatalogue)
  const stockRows = useMemo<CatalogueRow[]>(() => {
    if (stockStored.updatedAt !== null) return stockStored.items
    const bound = resources?.stock?.data?.data
    return Array.isArray(bound) ? bound as CatalogueRow[] : []
  }, [stockStored.items, stockStored.updatedAt, resources])
  const bindings = useMemo<ProductBindings>(() => (stockBound ? { ...configBindings, stock: TILL_STOCK_FIELD } : configBindings), [stockBound, configBindings])
  const stocked = useMemo(
    () => (stockBound ? withLocationStock(rows, stockRows, configBindings, sessionLocation) : rows),
    [stockBound, rows, stockRows, configBindings, sessionLocation],
  )
  const index = useMemo(() => buildCatalogueIndex(stocked, searchBindingsFrom(bindings)), [stocked, bindings])
  const products = useMemo(() => stocked.map((row) => productFromRow(row, bindings)), [stocked, bindings])
  // Lines already in the cart (or held) take these rows, so their stock check reads the till's current count.
  const rowsByKey = useMemo(() => new Map<string, unknown>(products.map((product) => [product.key, product.row])), [products])
  useFreshCartRows(cart.scopeKey, rowsByKey)
  // The held list names an Engine-only sale's lines from these titles, so every catalogue row is published, not only the stocked ones.
  const publishTitles = useTillNames((state) => state.publish)
  useEffect(() => {
    publishTitles(Object.fromEntries(rows.map((row) => { const product = productFromRow(row, bindings); return [product.key, product.title] })))
  }, [rows, bindings, publishTitles])
  const rankRows = resources?.rank?.data?.data
  const ranks = useMemo(() => rankPositions(Array.isArray(rankRows) ? rankRows as CatalogueRow[] : undefined, bindings), [rankRows, bindings])
  const categoryRows = resources?.categories?.data?.data
  const labels = useMemo(() => categoryLabels(Array.isArray(categoryRows) ? categoryRows as CatalogueRow[] : undefined, bindings.category_label_field), [categoryRows, bindings])
  const favourites = useMemo(() => favouriteProducts(products, bindings.favourite, FAVOURITE_TILES), [products, bindings])
  const categories = useMemo(() => categoryGroups(products, labels), [products, labels])
  // Read on every render: a sale settled elsewhere on the page shows at once, and the list is six rows.
  const recent = recentProducts(readRecentSales(cart.scopeKey), products, RECENT_LIMIT)

  const [text, setText] = useState('')
  const [limit, setLimit] = useState(FIRST_PAGE)
  const [active, setActive] = useState(0)
  const [stockOnly, setStockOnly] = useState(false)
  const [filter, setFilter] = useState<TillFilter>(ALL_PRODUCTS)
  const [scanning, setScanning] = useState(false)
  // Read once: a browser with no barcode reader or camera never shows the camera button.
  const [canScan] = useState(cameraScanSupported)
  const inputRef = useRef<HTMLInputElement>(null)

  // "Sold 2 min ago" keeps up with the clock while the till is open.
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    inputRef.current?.focus()
    // "/" from anywhere on the till (outside a field) puts the cursor in the search box, as the register hints say.
    const onSlash = (event: globalThis.KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || isTextField(event.target)) return
      event.preventDefault()
      inputRef.current?.focus()
    }
    document.addEventListener('keydown', onSlash)
    return () => document.removeEventListener('keydown', onSlash)
  }, [])

  // A completed sale, or New sale, starts the next one: the last add's status and count go, and the search is ready.
  useEffect(() => {
    const startNextSale = () => {
      // The favourite badges read the cart, which the sale just emptied: re-render to show that.
      setNow(Date.now())
      inputRef.current?.focus()
    }
    // The payment step dispatches operation-completed once the sale has settled.
    window.addEventListener(NEW_SALE_EVENT, startNextSale)
    window.addEventListener('undakit:operation-completed', startNextSale)
    return () => {
      window.removeEventListener(NEW_SALE_EVENT, startNextSale)
      window.removeEventListener('undakit:operation-completed', startNextSale)
    }
  }, [])

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  const scoped = useMemo(() => productsInFilter(products, filter, { favourites, recent, ranks }), [products, filter, favourites, recent, ranks])
  // Search runs over the products the chip keeps, so a word and a chip narrow together.
  const scopedIndex = useMemo(() => {
    if (filter.kind === 'all') return index
    const keep = new Set(scoped.map((product) => product.key))
    return { ...index, items: index.items.filter((item) => keep.has(item.key)) }
  }, [index, filter, scoped])
  const typing = text.trim() !== ''
  const { quantity = 1, query } = splitQuantity(text)
  const barcodeQuery = BARCODE.test(query)
  const result = useMemo(
    () => (typing ? searchCatalogue(scopedIndex, text, { ranks, limit, inStockOnly: stockOnly }) : undefined),
    [typing, scopedIndex, text, ranks, limit, stockOnly],
  )
  const results = useMemo(() => (result?.items ?? []).map((hit) => productFromRow(hit.row, bindings)), [result, bindings])
  const total = result?.total ?? 0
  const current = Math.min(active, Math.max(0, results.length - 1))
  // The name and its size, as the toast and the rows say them.
  const label = (product: Product) => [product.name, product.size].filter(Boolean).join(' ')
  const inSaleCount = (key: string) => cart.items.find((item) => lineId(item) === key)?.quantity ?? 0
  const money = (rate: string | null) => (rate === null ? '—' : formatCurrency(rate, currency, resolvePrecision(undefined, settings?.currency_precision)))

  // One toast queue for the whole app: a new message replaces the one on screen. Finder feedback clears in 1.6 s.
  // While the scan sheet is open, the feedback sits above its footer, so it never covers Done.
  const say = (text: string) => toast.show({ message: text, durationMs: TILL_FINDER_TOAST_MS, tillSurface: scanning ? 'scan' : 'sale' })
  // The cart's item count, which the scan sheet's Done button shows.
  const itemCount = cart.items.reduce((sum, item) => sum + item.quantity, 0)

  const reset = () => {
    setText('')
    setLimit(FIRST_PAGE)
    setActive(0)
  }

  // Adds the exact item for a barcode (never the best partial match); null when nothing was added.
  const scanCode = (code: string): ScanOutcome | null => {
    const exact = index.items.find((item) => item.barcode === code)
    if (!exact) {
      // TODO(design-copy): the POS-Search board draws no copy for a scan that finds nothing; this is the existing short line.
      say(`No item with barcode ${code}`)
      return null
    }
    const product = productFromRow(exact.row, bindings)
    if (!add(product, 1)) return null
    return { title: product.title, price: money(product.rate) }
  }

  // Returns false when nothing was added (no price, or out of stock).
  const add = (product: Product, count: number): boolean => {
    if (product.rate === null || !product.key) return false
    if (product.outOfStock) {
      say(`${product.name} is out of stock`)
      return false
    }
    onAction('tap', { name: product.key, product: product.key, product_name: product.title, rate: product.rate, quantity: count, row: product.row })
    reset()
    say(`Added ${count > 1 ? `${count} × ` : ''}${label(product)}`)
    inputRef.current?.focus()
    return true
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive(Math.min(Math.max(0, current + step), Math.max(0, results.length - 1)))
    } else if (event.key === 'Escape') {
      event.preventDefault()
      reset()
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (!typing) return
      if (barcodeQuery) scanCode(normalizeText(query).replace(/[^\p{L}\p{N}]/gu, ''))
      else if (results[current]) add(results[current], quantity)
    }
  }

  const ownerCanCreate = isAdmin && Boolean(config.source_doctype)
  const closeScan = () => {
    setScanning(false)
    inputRef.current?.focus()
  }

  return (
    <div className="space-y-2" data-product-finder>
      <div className="flex gap-2 border-b border-ws-line-faint bg-ws-surface pb-2 pt-2.5">
        <Input
          ref={inputRef}
          search
          value={text}
          disabled={disabled}
          onChange={(event) => { setText(event.target.value); setLimit(FIRST_PAGE); setActive(0) }}
          onKeyDown={onKeyDown}
          onClear={() => { setLimit(FIRST_PAGE); setActive(0) }}
          role="combobox"
          aria-label="Search products by name, code or barcode"
          aria-expanded={typing}
          aria-controls="product-finder-results"
          aria-activedescendant={typing && results[current] ? `product-finder-${current}` : undefined}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="done"
          placeholder="Search name, code or barcode"
          className="min-w-0 flex-1"
          inputClassName={cn('h-12 rounded-xl border-2 pl-[38px] pr-10 text-base focus-visible:shadow-none focus-visible:outline-none', text.trim() !== '' && 'border-ws-accent')}
        />
        {canScan && (
          <Button type="button" variant="secondary" aria-label="Scan with camera" className="size-12 shrink-0 rounded-xl border border-ws-line-2 bg-ws-paper p-0" onClick={() => setScanning(true)}>
            <Camera aria-hidden="true" className="size-5" />
          </Button>
        )}
      </div>

      <ProductFinderFilters
        filter={filter}
        onFilter={(next) => { setFilter(next); setLimit(FIRST_PAGE); setActive(0) }}
        total={products.length}
        favourites={favourites.length}
        recent={recent.length}
        categories={categories}
      />

      {typing && (
        <div className="flex min-h-7 flex-wrap items-center gap-1.5 text-xs text-ws-ink-3">
          <p aria-live="polite" className="m-0 min-w-0 flex-1">
            {total > 0 ? resultLine(total, barcodeQuery) : ''}
          </p>
          {quantity > 1 && total > 0 && (
            <span className="inline-flex h-6 items-center rounded-full bg-ws-info-tint px-2 text-xs font-bold text-ws-info-ink">{`Adds ${quantity}`}</span>
          )}
          <button
            type="button"
            aria-pressed={stockOnly}
            onClick={() => { setStockOnly(!stockOnly); setLimit(FIRST_PAGE); setActive(0) }}
            className={cn('h-7 shrink-0 rounded-full border px-2.5 text-xs font-semibold text-ws-ink touch:h-11', stockOnly ? 'border-ws-accent bg-ws-sel' : 'border-ws-line-2 bg-ws-paper')}
          >
            In stock only
          </button>
        </div>
      )}

      {typing ? (
        <>
          {total > 0 && (
            <ul id="product-finder-results" role="listbox" aria-label="Results" className="m-0 flex list-none flex-col gap-0.5 p-0">
              {results.map((product, position) => (
                <li key={`${product.key}-${position}`} id={`product-finder-${position}`} role="option" aria-selected={position === current}>
                  <ProductRow
                    product={product}
                    parts={titleParts(product.name, barcodeQuery ? '' : query)}
                    detail={barcodeQuery && product.barcode ? `Barcode ${product.barcode}` : [product.category, product.code].filter(Boolean).join(' · ')}
                    active={position === current}
                    addLabel={quantity > 1 ? `+${quantity}` : '+'}
                    money={money}
                    onAdd={() => add(product, quantity)}
                  />
                </li>
              ))}
            </ul>
          )}
          {total > limit && (
            <Button type="button" variant="secondary" className="mt-2 h-11 min-h-11 w-full" onClick={() => setLimit(limit + MORE_PAGE)}>
              {`Show ${Math.min(MORE_PAGE, total - limit)} more of ${total}`}
            </Button>
          )}
          {total === 0 && (
            <div className="flex flex-col items-center gap-2.5 px-3 py-8 text-center">
              <strong className="text-base">{`Nothing called “${query}”`}</strong>
              <span className="text-[13px] text-ws-ink-3">{result?.suggestion ? `Did you mean “${result.suggestion}”?` : 'Check the spelling, or try the code on the shelf label.'}</span>
              <div className="flex flex-wrap justify-center gap-2">
                {result?.suggestion && <Button type="button" variant="primary" className="h-11 min-h-11" onClick={() => setText(result.suggestion ?? '')}>{`Search “${result.suggestion}”`}</Button>}
                {ownerCanCreate && <Button type="button" variant="secondary" className="h-11 min-h-11" onClick={() => onAction('create', { doctype: config.source_doctype })}>Add it to the catalogue</Button>}
              </div>
              {ownerCanCreate && <span className="text-xs text-ws-ink-3">Owners can add it to the catalogue from the sale afterwards.</span>}
            </div>
          )}
        </>
      ) : (
        <ProductFinderBrowse
          key={filter.kind === 'category' ? `category:${filter.value}` : filter.kind}
          filter={filter}
          products={scoped}
          recent={recent}
          now={now}
          money={money}
          inSaleCount={inSaleCount}
          onAdd={(product) => add(product, 1)}
        />
      )}
      {scanning && <ProductScanSheet items={itemCount} onCode={scanCode} onClose={closeScan} />}
    </div>
  )
}

function isTextField(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement)
}

function resultLine(total: number, barcode: boolean): string {
  return `${total} ${total === 1 ? 'match' : 'matches'}${barcode ? ' for barcode' : ''} · best sellers first`
}
