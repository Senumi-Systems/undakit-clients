import { useEffect, useState } from 'react'
import { lineId, useScopedCart, type CartItem } from '@/lib/cart-store'
import { useSaleNumberStore } from '@/lib/till-numbers'
import { useTillSession } from '@/lib/till-session'
import { exactCartTotal } from '@/lib/checkout'
import { applyKey, entryQuantity } from '@/lib/quantity-entry'
import { cn } from '@/lib/utils'
import { Button } from './StudioPrimitives'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ChevronDown, Delete, Minus, Plus, ShoppingCart, Trash2, User } from 'lucide-react'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { HeldCartControls } from './HeldCarts'
import { useHeldScreen } from './held-screen'
import { lineStockShort } from '@/lib/till-stock'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back']
// Board sizes: the stepper is 40 x 36 per step and the remove button 36 x 36; phone controls are 44 px (touch).
const STEP = 'inline-flex h-9 w-10 items-center justify-center text-ws-ink hover:bg-ws-surface-2 disabled:opacity-45 touch:h-11 touch:w-11'

/** Numeric keypad sheet that sets one line's quantity; entry stays text until Done. */
export function QuantityKeypad({ title, current, onSet, onClose }: {
  title: string
  current: number
  onSet: (quantity: number) => void
  onClose: () => void
}) {
  const [entry, setEntry] = useState('')
  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose() }}>
      <SheetContent side="bottom" showCloseButton={false} className="mx-auto max-w-md p-4">
        <SheetHeader className="p-0">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>Enter a quantity. Zero removes the line.</SheetDescription>
        </SheetHeader>
        <output aria-label="Quantity" className={cn('block rounded-md border px-4 py-3 text-right text-3xl font-semibold tabular-nums', !entry && 'text-muted-foreground')}>
          {entry || current}
        </output>
        <div className="grid grid-cols-3 gap-2">
          {KEYS.map((key) => (
            <Button key={key} type="button" variant="outline" className="h-14 text-xl" aria-label={key === 'back' ? 'Backspace' : key} onClick={() => setEntry((value) => applyKey(value, key))}>
              {key === 'back' ? <Delete className="h-5 w-5" /> : key}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="h-12" onClick={onClose}>Cancel</Button>
          <Button type="button" className="h-12" onClick={() => { if (entry) onSet(entryQuantity(entry)); onClose() }}>Done</Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function CartLine({ item, money, active, onIncrement, onDecrement, onEdit, onRemove }: {
  item: CartItem
  money: (value: unknown) => string
  active: boolean
  onIncrement: () => void
  onDecrement: () => void
  onEdit: () => void
  onRemove: () => void
}) {
  const label = item.product_name || item.product || item.name
  const short = lineStockShort(item)
  return (
    <li data-line={lineId(item)} aria-current={active || undefined} className={cn('flex flex-col gap-1.5 border-b border-ws-line-faint px-4 py-3 transition-colors [transition-duration:400ms]', active && 'bg-ws-sel')}>
      <div className="flex items-baseline gap-2">
        <p className="min-w-0 flex-1 text-[15px] font-semibold break-words text-ws-ink">{label}</p>
        <span className="shrink-0 text-[15px] font-bold tabular-nums">{money(exactCartTotal([item]))}</span>
      </div>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-[13px] text-ws-ink-3">{`${money(item.rate)} each`}</p>
        <div role="group" aria-label={`Quantity of ${label}`} className="flex items-center overflow-hidden rounded-[10px] border border-ws-line-2">
          <button type="button" className={STEP} aria-label="One less" onClick={onDecrement}><Minus aria-hidden="true" className="size-4" /></button>
          <button type="button" className="min-w-9 px-1 text-center text-sm font-bold tabular-nums text-ws-ink" aria-label={`Quantity of ${label}: ${item.quantity}. Tap to enter`} onClick={onEdit}>{item.quantity}</button>
          <button type="button" className={STEP} aria-label="One more" onClick={onIncrement}><Plus aria-hidden="true" className="size-4" /></button>
        </div>
        <button type="button" className="inline-flex size-9 touch:size-11 items-center justify-center rounded-lg text-ws-ink-3 hover:bg-ws-surface-2" aria-label={`Remove ${label}`} onClick={onRemove}><Trash2 aria-hidden="true" className="size-4" /></button>
      </div>
      {short !== null && <p role="alert" className="m-0 text-[13px] font-semibold text-ws-red">{`Only ${short} in stock. Lower the quantity, or count stock first.`}</p>}
    </li>
  )
}

/**
 * The sale header, as drawn over the sale and over payment and done: the sale number, Hold, Held (n)
 * and the customer. The chevron closes the phone sheet; it is hidden on desktop.
 */
export function SaleHeader() {
  const { scopeKey } = useScopedCart()
  const saleNo = useSaleNumberStore((state) => (scopeKey ? state.slots[scopeKey]?.current : undefined))
  const { closeSheet } = useHeldScreen()
  // TODO(design-data): the customer on the sale. Studio has no customer source yet, so every sale is a walk-in sale and the button is not interactive.
  return (
    <div className="flex items-center gap-2 border-b border-ws-line px-4 py-3.5">
      <button type="button" aria-label="Close sale" onClick={closeSheet} className="inline-flex size-9 touch:size-11 shrink-0 items-center justify-center rounded-lg text-ws-ink hover:bg-ws-surface-2 @min-[861px]/app:hidden">
        <ChevronDown aria-hidden="true" className="size-[18px]" />
      </button>
      <strong className="shrink-0 text-base whitespace-nowrap">{saleNo ?? 'New sale'}</strong>
      <span className="flex-1" />
      <HeldCartControls />
      <Button type="button" variant="secondary" disabled className="h-9 max-w-[150px] min-w-0 shrink overflow-hidden rounded-lg px-3 text-sm font-semibold disabled:pointer-events-auto disabled:cursor-default disabled:opacity-100">
        <User aria-hidden="true" className="size-4 shrink-0" />
        <span className="truncate">Walk-in customer</span>
      </Button>
    </div>
  )
}

/**
 * CartPanel is the sale: the sale number and customer with Hold and Held in its header, then the
 * lines with quantity steps. The total and Take payment belong to the register's sale column.
 * Void last is a keyboard shortcut only; a line is removed with its remove button.
 * The cart is persisted by the cart store.
 */
export default function CartPanel() {
  const { data: settings } = useSiteSettings()
  const currency = settings?.currency || 'KES'
  const precision = resolvePrecision(undefined, settings?.currency_precision)
  const money = (value: unknown) => formatCurrency(value, currency, precision)
  const { items, lastAdded, scopeKey, increment, decrement, setQuantity, removeLine } = useScopedCart()
  const till = useTillSession()?.till ?? ''
  const [editing, setEditing] = useState<string | null>(null)
  const lastQuantity = items.find((item) => lineId(item) === lastAdded)?.quantity

  useEffect(() => {
    if (!lastAdded) return
    const rows = document.querySelectorAll<HTMLElement>('[data-line]')
    Array.from(rows).find((row) => row.dataset.line === lastAdded)?.scrollIntoView?.({ block: 'nearest' })
  }, [lastAdded, lastQuantity])

  // The open sale takes its number from the till's block on its first line; it keeps that number through a hold.
  useEffect(() => {
    if (!scopeKey) return
    const numbers = useSaleNumberStore.getState()
    numbers.load(scopeKey)
    if (items.length === 0) {
      if (numbers.slot(scopeKey).current) numbers.setCurrent(scopeKey, undefined)
    } else if (till) {
      numbers.ensureCurrent(scopeKey, till)
    }
  }, [items.length, scopeKey, till])
  if (items.length === 0) {
    return (
      <div>
        <SaleHeader />
        <div className="px-6 py-12 text-center">
          <ShoppingCart aria-hidden="true" className="mx-auto mb-3 size-8 text-ws-ink-3" />
          <p className="text-[15px] text-ws-ink-2">Scan or tap a product to start.</p>
          <p className="mt-1 text-[13px] text-ws-ink-3">Barcode scanners type straight into the search box.</p>
        </div>
      </div>
    )
  }

  const editingItem = items.find((item) => lineId(item) === editing)
  return (
    <div>
      <SaleHeader />
      <ul>
        {items.map((item) => {
          const id = lineId(item)
          return <CartLine key={id} item={item} money={money} active={id === lastAdded} onIncrement={() => increment(id)} onDecrement={() => decrement(id)} onEdit={() => setEditing(id)} onRemove={() => removeLine(id)} />
        })}
      </ul>
      {editingItem && (
        <QuantityKeypad key={editing} title={editingItem.product_name || editingItem.product || editingItem.name || 'Quantity'} current={editingItem.quantity} onSet={(quantity) => setQuantity(editing as string, quantity)} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}
