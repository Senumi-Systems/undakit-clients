import { useEffect, useState } from 'react'
import { ChevronLeft, Info } from 'lucide-react'
import { HELD_LIMIT, useScopedCart, type CartItem } from '@/lib/cart-store'
import { exactCartTotal } from '@/lib/checkout'
import { lineStockShort } from '@/lib/till-stock'
import { Button, Input } from './StudioPrimitives'
import { TILL_CONFIRM_TOAST_MS, toast } from '@/components/ui/toast'
import { useHeldScreen } from './held-screen'
import { useTillHeld } from '@/lib/till-held'
import { useHoldSale } from './use-hold-sale'
import { useTillSession } from '@/lib/till-session'
import type { HeldEntry } from '@/lib/till-held-sync'

/** Shown when an Engine-only held sale cannot be read for recall or rename. */
const HELD_LOAD_FAILED = 'Couldn’t load this held sale. Check the connection and try again.'

/** The held time in the meta line: 24-hour, as the board writes it. */
const clockLabel = (at: number) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
const lineName = (line: CartItem) => line.product_name || line.product || line.name || ''
const itemsLine = (items: CartItem[]) => items.map((line) => `${line.quantity} × ${lineName(line)}`).join(', ')

/** Hold and Held (n) in the sale header. Hold keeps the sale on this device; Held opens the held list. */
export function HeldCartControls() {
  const { items } = useScopedCart()
  const { entries } = useTillHeld(useTillSession())
  const screen = useHeldScreen()
  const hold = useHoldSale()
  // An empty sale keeps Hold focusable and dimmed (aria-disabled, as drawn), so it does nothing when pressed.
  const empty = items.length === 0
  return (
    <div className="flex shrink-0 items-center gap-1">
      <Button
        type="button"
        variant="secondary"
        className="h-9 min-h-9 rounded-lg px-3 text-sm font-semibold aria-disabled:opacity-50"
        aria-disabled={empty || undefined}
        onClick={empty ? undefined : hold}
      >
        Hold
      </Button>
      <Button type="button" variant="quiet" className="h-9 min-h-9 px-2 text-sm font-semibold" aria-label={`${entries.length} held sales`} onClick={screen.openHeld}>
        {`Held (${entries.length})`}
      </Button>
    </div>
  )
}

/** One held sale's card: its name, total, when and by whom, what is in it, and Recall, Rename and Delete. */
function HeldCard({ entry, money, editing, remoteReady, onEdit, onRecall, onRename, onDelete }: {
  entry: HeldEntry
  money: (value: string) => string
  editing: boolean
  /** Whether Engine-only rows can be recalled and renamed: their lines and the rename operation are published. */
  remoteReady: boolean
  onEdit: (id: string | null) => void
  onRecall: (entry: HeldEntry) => void
  onRename: (entry: HeldEntry, name: string) => Promise<void>
  onDelete: (entry: HeldEntry) => void
}) {
  // The list shows an Engine-only row's total; its lines are read from the Engine when it is recalled or renamed.
  const total = entry.total ?? exactCartTotal(entry.items)
  const locked = entry.fromServer && !remoteReady
  const [draft, setDraft] = useState(entry.name)
  const save = () => {
    void onRename(entry, draft)
    onEdit(null)
  }
  return (
    <li className="flex flex-col gap-3 rounded-[14px] border border-ws-line bg-ws-paper p-4">
      {editing ? (
        <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); save() }}>
          <label className="text-[13px] font-semibold text-ws-ink-2" htmlFor={`rename-${entry.id}`}>Name</label>
          <div className="flex gap-2">
            <Input
              id={`rename-${entry.id}`}
              autoFocus
              maxLength={40}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onEdit(null) } }}
              className="min-h-11 flex-1 text-sm"
            />
            <Button type="submit" className="h-11 min-h-11 rounded-lg px-4 text-sm font-semibold">Save</Button>
          </div>
        </form>
      ) : (
        <div className="flex items-start gap-3">
          <strong className="min-w-0 flex-1 text-base font-bold break-words">{entry.name}</strong>
          <span className="shrink-0 text-base font-bold tabular-nums">{money(total)}</span>
        </div>
      )}
      <p className="m-0 text-[13px] text-ws-ink-3">{`${entry.saleNo ? `${entry.saleNo} · ` : ''}held at ${clockLabel(entry.createdAt)}${entry.heldBy ? ` by ${entry.heldBy}` : ''}`}</p>
      {entry.items.length > 0 && <p className="m-0 text-sm text-ws-ink-2">{itemsLine(entry.items)}</p>}
      <div className="flex flex-wrap gap-1.5">
        <Button type="button" className="h-11 min-h-11 flex-[2_1_0] rounded-lg text-sm font-semibold" aria-label={`Recall ${entry.name}`} disabled={locked} onClick={() => onRecall(entry)}>Recall</Button>
        <Button type="button" variant="secondary" className="h-11 min-h-11 flex-[1_1_0] rounded-lg text-sm font-semibold" aria-label={`Rename ${entry.name}`} disabled={locked} onClick={() => { setDraft(entry.name); onEdit(entry.id) }}>Rename</Button>
        <Button type="button" variant="secondary" className="h-11 min-h-11 flex-[1_1_0] rounded-lg text-sm font-semibold text-ws-red" aria-label={`Delete ${entry.name}`} onClick={() => onDelete(entry)}>Delete</Button>
      </div>
    </li>
  )
}

/** The held-list screen: the register's body while it is open. Esc returns to the sale. */
export function HeldScreen({ money, onBack }: { money: (value: string) => string; onBack: () => void }) {
  const { items } = useScopedCart()
  const { entries, current: openSaleNo, recall: recallSale, rename, remove: removeSale, remoteReady } = useTillHeld(useTillSession())
  const [editing, setEditing] = useState<string | null>(null)
  const current = exactCartTotal(items)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && editing === null) onBack()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing, onBack])

  // Toast copy as the held-list board draws it: the recalled time, the sale held in its place, and any short stock.
  const recall = async (entry: HeldEntry) => {
    const swapping = items.length > 0
    if (!(await recallSale(entry))) {
      if (entry.fromServer) toast.show({ message: HELD_LOAD_FAILED, durationMs: TILL_CONFIRM_TOAST_MS })
      return
    }
    const swap = swapping ? `Your current sale${openSaleNo ? ` ${openSaleNo}` : ''} is held.` : ''
    const short = entry.items.find((line) => lineStockShort(line) !== null)
    toast.show({ message: [`Recalled ${entry.name}.`, swap, short && `Check stock: ${lineName(short)}.`].filter(Boolean).join(' '), durationMs: TILL_CONFIRM_TOAST_MS })
    onBack()
  }
  const renameHeldSale = async (entry: HeldEntry, name: string) => {
    if (!(await rename(entry, name)) && entry.fromServer) toast.show({ message: HELD_LOAD_FAILED, durationMs: TILL_CONFIRM_TOAST_MS })
  }
  const remove = (entry: HeldEntry) => {
    removeSale(entry)
    toast.show({ message: entry.saleNo ? `Deleted held sale ${entry.saleNo}. It’s recorded as voided.` : `Deleted held sale ${entry.name}.`, durationMs: TILL_CONFIRM_TOAST_MS })
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-ws-surface px-1 pt-6 pb-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div className="mx-auto flex max-w-[600px] flex-col gap-4">
        <div className="flex items-start gap-2">
          <Button type="button" variant="quiet" className="size-10 shrink-0 rounded-[10px] p-0" aria-label="Back to the sale" onClick={onBack}>
            <ChevronLeft aria-hidden="true" className="size-[18px]" />
          </Button>
          <div className="flex min-w-0 flex-col">
            <h1 className="m-0 text-xl font-bold tracking-[-0.01em]">Held sales</h1>
            <p className="m-0 text-[13px] text-ws-ink-3">{`${entries.length} of ${HELD_LIMIT} on this till · saved on this device first, so it works offline`}</p>
          </div>
        </div>
        {items.length > 0 && (
          <div role="status" className="flex items-center gap-2.5 rounded-xl bg-ws-info-tint px-3.5 py-3 text-sm text-ws-info-ink">
            <Info aria-hidden="true" className="size-[18px] shrink-0" />
            <span>{`Your current sale (${money(current)}) will be held when you recall another.`}</span>
          </div>
        )}
        {entries.length === 0 ? (
          <p className="m-0 rounded-[14px] border border-dashed border-ws-line-2 px-5 py-10 text-center text-sm text-ws-ink-2">
            No held sales on this till. Hold a sale from the sale header or the ⋯ menu to serve the next customer.
          </p>
        ) : (
          <ul aria-label="Held sales" className="m-0 flex list-none flex-col gap-2.5 p-0">
            {entries.map((entry) => (
              <HeldCard key={entry.id} entry={entry} money={money} editing={editing === entry.id} remoteReady={remoteReady} onEdit={setEditing} onRecall={recall} onRename={renameHeldSale} onDelete={remove} />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

