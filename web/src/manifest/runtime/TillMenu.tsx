import { useState } from 'react'
import { Ellipsis } from 'lucide-react'
import { Popover } from '@/components/ui/popover'
import { useHoldSale } from '@/components/views/use-hold-sale'
import { useHeldScreen } from '@/components/views/held-screen'
import { toast, TILL_CONFIRM_TOAST_MS } from '@/components/ui/toast'
import { useTillHeld } from '@/lib/till-held'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { useTillSession } from '@/lib/till-session'
import { useShiftTotals } from '@/lib/till-shift-sales'
import { useScopedCart } from '@/lib/cart-store'
import { cn } from '@/lib/utils'

export interface TillMenuProps {
  /** Shift open time, HH:MM, from the session row. */
  since: string
  /** Summary line parts: the cashier and the counter. Missing parts are left out. */
  cashier?: string
  counter?: string
  /** The float, formatted for the summary line, such as "float KES 2,000". */
  float?: string
  /** Cash in or out: opens the pay-out step. */
  onCashInOut?: () => void
  /** Refund: opens the return lookup. Undefined when the catalog publishes no return operation. */
  onRefund?: () => void
  /** Close till and end shift: opens the existing close flow. */
  onCloseTill: () => void
}

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'

/** The menu icons as the WS-Till board draws them: 18 px, a 20-unit path, 2-unit round strokes. */
const ICON = {
  cash: 'M2 5h16v10H2zM10 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  refund: 'M4 10a6 6 0 1 0 2-4.5M4 3v3h3',
  hold: 'M7 4v12M13 4v12',
  held: 'M4 5h12M4 10h12M4 15h8',
  report: 'M5 2h7l3 3v13H5zM12 2v3h3M8 10h5M8 13h5',
  lock: 'M5 9h10v8H5zM7 9V6a3 3 0 0 1 6 0v3',
}

/**
 * The till header's ⋯ menu, as the WS-Till board draws it: a summary of the shift, then cash, refund, hold, held sales,
 * X report, and Close till last under a divider. Items disabled by the rules stay focusable (aria-disabled), as drawn.
 */
export function TillMenu({ since, cashier, counter, float, onCashInOut, onRefund, onCloseTill }: TillMenuProps) {
  const [open, setOpen] = useState(false)
  const { items } = useScopedCart()
  const { entries } = useTillHeld(useTillSession())
  const { totals, ready: xReportReady, load: loadTotals } = useShiftTotals()
  const { data: settings } = useSiteSettings()
  const held = useHeldScreen()
  const hold = useHoldSale()
  const saleOpen = items.length > 0
  const choose = (action?: () => void) => () => {
    setOpen(false)
    action?.()
  }
  const sales = totals?.sales
  const summary = [cashier, counter, sales === undefined ? undefined : `${sales} ${sales === 1 ? 'sale' : 'sales'}`, float].filter(Boolean).join(' · ')
  // The X report toast: the shift's Paid total so far. The shift stays open. Nothing is printed.
  const showXReport = async () => {
    const current = await loadTotals()
    const message = current
      ? `X report: ${formatCurrency(current.total, settings?.currency || 'KES', resolvePrecision(undefined, settings?.currency_precision))} so far. Shift still open.`
      : 'Couldn’t load the X report. Check the connection and try again.'
    toast.show({ message, durationMs: TILL_CONFIRM_TOAST_MS, tillSurface: 'sale' })
  }
  return (
    <>
      {/* Phone: the sheet rises over a 40% scrim, as drawn. A tap outside the sheet closes it (Popover). */}
      {open && <div aria-hidden="true" className="fixed inset-0 z-[59] hidden bg-[rgba(15,15,18,0.4)] max-tablet:block" />}
      <Popover
        open={open}
        onOpenChange={setOpen}
        kind="menu"
        label="Till menu"
        title={null}
        width={320}
        sheet
        trigger={
          // Phone: 44 px, as the phone boards render it. Desktop: 36 px, as drawn.
          <button type="button" aria-label="Till menu" onClick={() => setOpen((value) => !value)} className={cn('inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-ws-line-2 bg-ws-paper text-ws-ink hover:bg-ws-surface-2 @min-[761px]/app:size-9', focusRing)}>
            <Ellipsis aria-hidden="true" className="size-[18px]" />
          </button>
        }
      >
        <div className="border-b border-ws-line-faint px-2.5 pb-2.5 pt-2" data-till-menu-summary>
          <p className="text-sm font-bold text-ws-ink">{`Shift open since ${since}`}</p>
          <p className="text-[13px] text-ws-ink-3">{summary}</p>
        </div>
        <MenuItem icon={ICON.cash} label="Cash in or out of the drawer" hint="Pay-outs, change from the bank" disabled={!onCashInOut} onSelect={choose(onCashInOut)} />
        <MenuItem icon={ICON.refund} label="Refund a sale" disabled={!onRefund} onSelect={choose(onRefund)} />
        <MenuItem
          icon={ICON.hold}
          label="Hold this sale"
          hint={saleOpen ? 'Serve the next customer, come back to it' : 'Nothing to hold yet'}
          disabled={!saleOpen}
          onSelect={choose(hold)}
        />
        <MenuItem
          icon={ICON.held}
          label={`Held sales (${entries.length})`}
          hint={entries.length ? 'Recall, rename or delete' : 'None on this till'}
          onSelect={choose(held.openHeld)}
        />
        <MenuItem icon={ICON.report} label="X report" hint="Totals so far. The shift stays open." disabled={!xReportReady} onSelect={choose(showXReport)} />
        <div role="separator" className="my-1 h-px bg-ws-line-faint" />
        <MenuItem
          icon={ICON.lock}
          bold
          label="Close till and end shift"
          hint={saleOpen ? 'Finish or hold the open sale first' : 'Count cash, check, print the Z report'}
          disabled={saleOpen}
          onSelect={choose(onCloseTill)}
        />
      </Popover>
    </>
  )
}

function MenuItem({ icon, label, hint, disabled = false, bold = false, onSelect }: {
  icon: string
  label: string
  hint?: string
  disabled?: boolean
  bold?: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      role="menuitem"
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onSelect}
      className={cn('flex w-full items-center gap-3 rounded-[10px] px-2.5 text-left hover:bg-ws-surface-2 aria-disabled:cursor-not-allowed aria-disabled:text-ws-ink-3 aria-disabled:hover:bg-transparent', bold ? 'min-h-[52px]' : 'min-h-12', disabled ? 'text-ws-ink-3' : 'text-ws-ink', focusRing)}
    >
      <MenuIcon d={icon} />
      <span className="flex min-w-0 flex-col">
        <span className={cn('text-[15px]', bold ? 'font-bold' : 'font-medium')}>{label}</span>
        {hint && <span className="text-xs text-ws-ink-3">{hint}</span>}
      </span>
    </button>
  )
}

function MenuIcon({ d }: { d: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" className="shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
}
