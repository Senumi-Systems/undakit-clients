import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { soldAgo, titleParts, type Product, type RecentItem, type TillFilter } from '@/lib/till-product'
import { ProductRow } from './ProductFinderRow'

/** Products listed before "Show 30 more". */
const PAGE = 30
const FAVOURITE_NOTE = 'Favourites are the owner’s 12 fastest sellers, in a fixed order so cashiers learn where things are. Change them in Settings › Till.'

export interface BrowseProps {
  filter: TillFilter
  /** The products the filter keeps, already in listing order. */
  products: Product[]
  recent: RecentItem[]
  now: number
  money: (rate: string | null) => string
  inSaleCount: (key: string) => number
  onAdd: (product: Product) => void
}

/**
 * What the finder shows when nothing is typed: every product by default, or the products the chosen filter keeps.
 * Favourites are tiles; every other list is rows, a page at a time.
 */
export function ProductFinderBrowse(props: BrowseProps) {
  if (props.filter.kind === 'favourites') return <Favourites {...props} />
  return <ProductList {...props} />
}

function Favourites({ products: favourites, inSaleCount, money, onAdd }: BrowseProps) {
  if (favourites.length === 0) return null
  return (
    <div>
      <div className="grid grid-cols-3 gap-2 @min-[761px]/app:grid-cols-[repeat(auto-fill,minmax(140px,1fr))]">
        {favourites.map((product) => {
          const count = inSaleCount(product.key)
          const price = money(product.rate)
          return (
            <button
              key={product.key}
              type="button"
              disabled={product.rate === null}
              aria-label={`Add ${product.name} ${product.size}, ${price}`}
              onClick={() => onAdd(product)}
              className={cn(
                'relative flex min-h-21 flex-col items-start gap-1 rounded-xl border bg-ws-paper p-2.5 text-left text-ws-ink transition-colors disabled:opacity-50',
                count > 0 ? 'border-ws-accent' : 'border-ws-line',
              )}
            >
              <span className="pr-[22px] text-sm font-semibold leading-[1.25]">{product.name}</span>
              <span className="text-xs text-ws-ink-3">{product.size}</span>
              <strong className="mt-auto text-sm tabular-nums">{price}</strong>
              {count > 0 && (
                <span aria-hidden="true" className="absolute right-2 top-2 grid h-[22px] min-w-[22px] place-items-center rounded-full bg-ws-ink px-1.5 text-xs font-bold text-ws-paper">{count}</span>
              )}
            </button>
          )
        })}
      </div>
      <p className="mx-0.5 mt-2.5 text-xs text-ws-ink-3">{FAVOURITE_NOTE}</p>
    </div>
  )
}

function ProductList({ filter, products, recent, now, money, onAdd }: BrowseProps) {
  const [limit, setLimit] = useState(PAGE)
  const soldAt = new Map(recent.map((item) => [item.product.key, item.at]))
  const total = products.length
  return (
    <>
      <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
        {products.slice(0, limit).map((product) => (
          <li key={product.key}>
            <ProductRow
              product={product}
              parts={titleParts(product.name, '')}
              detail={filter.kind === 'recent' ? soldAgo(soldAt.get(product.key) ?? now, now) : [product.code, product.category].filter(Boolean).join(' · ')}
              money={money}
              onAdd={() => onAdd(product)}
            />
          </li>
        ))}
      </ul>
      {total > limit && (
        <Button type="button" variant="secondary" className="mt-2 h-11 min-h-11 w-full" onClick={() => setLimit(limit + PAGE)}>
          {`Show ${Math.min(PAGE, total - limit)} more of ${total}`}
        </Button>
      )}
    </>
  )
}
