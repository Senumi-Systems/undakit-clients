import { SkeletonRows } from '@/components/ui/skeleton'
import type { ViewComponentProps } from './registry'
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { attachmentUrl } from '@/lib/api/files'
import { lineId, useFreshCartRows, useScopedCart } from '@/lib/cart-store'
import { exactDecimalText } from '@/lib/decimal-input'
import { formatCurrency, useSiteSettings } from '@/lib/site-settings'
import { cn } from '@/lib/utils'

type Row = Record<string, unknown> & { name?: string }
const LOW_STOCK = 10

/**
 * ProductGrid renders large tappable tiles (name, price, stock, image) for the rows of its
 * data resource. A tap adds one to the scoped cart, a repeat tap increments it. Stock is only
 * a warning: an out-of-stock tile can still be added.
 */
export default function ProductGrid(props: ViewComponentProps) {
  const { data, isLoading, config, onAction } = props
  const { data: settings } = useSiteSettings()
  const cart = useScopedCart()
  const inCart = useMemo(() => new Map(cart.items.map((item) => [lineId(item), item.quantity])), [cart.items])

  const products = useMemo(() => (Array.isArray(data?.data) ? data.data : []) as Row[], [data])
  // Lines already in the cart take these rows, so their stock check reads today's count, not the one when added.
  const rowsByKey = useMemo(() => new Map<string, unknown>(products.filter((row) => row.name).map((row) => [String(row.name), row])), [products])
  useFreshCartRows(cart.scopeKey, rowsByKey)
  const bindings = config.bindings ?? {}
  const titleField = bindings.title || inferField(products, (value) => typeof value === 'string', ['name', 'title'])
  const priceField = bindings.price || inferField(products, (value) => exactDecimalText(value) !== null, [])
  // A published register owns its search box; document lists keep the one here.
  const showSearch = (config.version ?? 1) < 2
  const [search, setSearch] = useState('')

  if (isLoading) {
    return <SkeletonRows label="items" rows={4} columns={3} />
  }

  const emptyText = props.filterValue ? 'No items in this category' : props.searchValue ? 'No items match your search' : 'No items found'

  return (
    <div className="space-y-3">
      {showSearch && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            maxLength={128}
            value={search}
            onChange={(event) => { setSearch(event.target.value); onAction('search', { value: event.target.value }) }}
            placeholder="Search products…"
            aria-label="Search products"
            className="h-12 w-full rounded-md border bg-background pl-9 pr-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      )}
      {products.length === 0 ? (
        <div className="rounded-lg border p-8 text-center text-base text-muted-foreground">{emptyText}</div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3">
          {products.map((product) => {
            const key = String(product.name || '')
            const title = String(product[titleField ?? ''] || product.name || 'Unnamed record')
            const rate = exactDecimalText(priceField ? product[priceField] : undefined)
            return (
              <Tile
                key={key || JSON.stringify(product)}
                title={title}
                subtitle={bindings.subtitle ? String(product[bindings.subtitle] ?? '') : ''}
                price={rate === null ? '—' : formatCurrency(rate, settings?.currency || 'KES')}
                stock={bindings.badge ? stockLevel(product[bindings.badge]) : null}
                image={bindings.image ? imageSource(product[bindings.image]) : ''}
                count={inCart.get(key) ?? 0}
                disabled={rate === null || !key}
                onTap={() => {
                  if (rate === null || !key) return
                  // The price stays the exact decimal string all the way to the cart.
                  onAction('tap', { name: key, product: key, product_name: title, rate, quantity: 1, row: product })
                }}
              />
            )
          })}
        </div>
      )}
      {products.length > 0 && Boolean(data?.next_cursor) && <p className="text-center text-sm text-muted-foreground">Showing the first {products.length} items. Search to see more.</p>}
    </div>
  )
}

function Tile({ title, subtitle, price, stock, image, count, disabled, onTap }: {
  title: string
  subtitle: string
  price: string
  stock: number | null
  image: string
  count: number
  disabled: boolean
  onTap: () => void
}) {
  const [failed, setFailed] = useState('')
  const stockText = stock === null ? '' : stock <= 0 ? 'Out' : `${stock} left`
  return (
    <button
      type="button"
      aria-label={`Add ${title} to cart${stockText ? `, ${stockText.toLowerCase()}` : ''}${count ? `, ${count} in cart` : ''}`}
      disabled={disabled}
      onClick={onTap}
      className="relative flex min-h-24 min-w-12 flex-col justify-between gap-1 rounded-lg border bg-card p-2.5 text-left transition-colors hover:bg-muted/40 active:bg-muted/60 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {count > 0 && (
        <span data-in-cart className="absolute -top-2 right-1.5 z-10 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-sm font-bold tabular-nums text-primary-foreground">{count}</span>
      )}
      <span className="flex min-w-0 items-start gap-2">
        {image && failed !== image ? (
          <img src={image} alt="" loading="lazy" onError={() => setFailed(image)} className="h-10 w-10 shrink-0 rounded object-cover" />
        ) : (
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-muted text-sm font-semibold text-muted-foreground">{initials(title)}</span>
        )}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm font-medium leading-5">{title}</span>
          {subtitle && <span className="block truncate text-sm leading-5 text-muted-foreground">{subtitle}</span>}
        </span>
      </span>
      <span className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <span className="whitespace-nowrap text-base font-bold tabular-nums text-brand">{price}</span>
        {stockText && (
          <span className={cn('shrink-0 rounded px-1.5 text-sm leading-5', stock !== null && stock <= 0 ? 'bg-destructive/10 font-semibold text-destructive' : stock !== null && stock < LOW_STOCK ? 'bg-amber-500/15 font-semibold text-amber-800 dark:text-amber-300' : 'bg-muted text-muted-foreground')}>{stockText}</span>
        )}
      </span>
    </button>
  )
}

function stockLevel(value: unknown): number | null {
  const level = typeof value === 'string' && value.trim() === '' ? NaN : Number(value)
  return Number.isFinite(level) ? level : null
}

/** A stored attachment goes through the file endpoint with the tenant prefix; absolute URLs are used as is. */
function imageSource(value: unknown): string {
  return typeof value === 'string' ? attachmentUrl(value) : ''
}

/** First letters of the first two words ("Mandazi (6 pack)" is "MP"); a digit when the name has no letters. */
function initials(title: string): string {
  const letters = title.match(/(?<![\p{L}\p{N}])\p{L}/gu) ?? [title.match(/\p{N}/u)?.[0] ?? '?']
  return letters.slice(0, 2).join('').toUpperCase()
}

function inferField(rows: Row[], predicate: (value: unknown) => boolean, preferred: string[]): string | undefined {
  const sample = rows[0]
  if (!sample) return undefined
  const preferredMatch = preferred.find((field) => predicate(sample[field]))
  if (preferredMatch) return preferredMatch
  return Object.entries(sample).find(([key, value]) => !key.startsWith('_') && predicate(value))?.[0]
}
