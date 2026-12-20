import { cn } from '@/lib/utils'
import type { Product, TitlePart } from '@/lib/till-product'

/** One product line: title with matches, detail, price, stock, and a full-row tap target with the add button inside. */
export function ProductRow({ product, parts, detail, active = false, addLabel = '+', showStock = true, money, onAdd }: {
  product: Product
  parts: TitlePart[]
  detail: string
  active?: boolean
  addLabel?: string
  showStock?: boolean
  money: (rate: string | null) => string
  onAdd: () => void
}) {
  const stockText = product.outOfStock ? 'Out of stock' : product.stock === null ? '' : `${product.stock} left`
  return (
    <button
      type="button"
      tabIndex={-1}
      onClick={onAdd}
      disabled={product.rate === null}
      className={cn(
        'flex min-h-14 w-full items-center gap-2.5 rounded-[10px] px-2.5 py-1.5 text-left text-ws-ink transition-colors [transition-duration:120ms] disabled:opacity-50',
        active ? 'bg-ws-sel' : 'bg-transparent hover:bg-ws-surface-2',
        product.outOfStock && 'opacity-55',
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[15px]">
          {parts.map((part, index) => (part.hit ? <strong key={index} className="rounded-[3px] bg-ws-sel">{part.text}</strong> : <span key={index}>{part.text}</span>))}
          {product.size && <span className="ml-1 text-ws-ink-3">{product.size}</span>}
        </span>
        {detail && <span className="text-xs text-ws-ink-3">{detail}</span>}
      </span>
      <span className="flex shrink-0 flex-col items-end">
        <strong className="text-[15px] tabular-nums">{money(product.rate)}</strong>
        {showStock && stockText && (
          <span className={cn('text-xs', product.outOfStock ? 'text-ws-red-ink' : product.lowStock ? 'text-ws-amber-ink' : 'text-ws-ink-3')}>{stockText}</span>
        )}
      </span>
      <span aria-hidden="true" className={cn('grid size-9 shrink-0 place-items-center rounded-[10px] font-bold', active ? 'bg-ws-ink text-ws-paper' : 'bg-ws-surface-2 text-ws-ink')}>
        {addLabel}
      </span>
    </button>
  )
}
