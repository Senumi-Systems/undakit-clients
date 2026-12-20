import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { HeldScreenContext } from '@/components/views/held-screen'
import { HeldScreen } from '@/components/views/HeldCarts'
import { SaleHeader } from '@/components/views/CartPanel'
import { ChevronLeft } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { lineId, useScopedCart } from '@/lib/cart-store'
import { lineStockShort } from '@/lib/till-stock'
import { NEW_SALE_EVENT } from '@/lib/receipt-store'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { cn } from '@/lib/utils'
import { CoverBottomNav } from './CoverBottomNav'
import { shortcutProps } from '@/lib/register-shortcuts'
import { ShortcutHelp } from './ShortcutHelp'
import { useRegisterShortcuts } from './useRegisterShortcuts'
import { sitePath } from '@/lib/basepath'
import { useOnline } from '@/lib/online'

export interface RegisterLayoutViewProps {
  main: ReactNode
  /** The sale: lines and the sale header. Shown in the right column, and in the phone sheet. */
  side: ReactNode
  /** The payment step. Opened by Take payment: in the side column on desktop, inside the sale sheet on phones. */
  payment?: ReactNode
  status?: ReactNode
  actions?: ReactNode
  /** The F1 shortcut sheet. It has no header trigger, as drawn; the keyboard opens it. */
  shortcutHelp?: ReactNode
  /** Keyboard hints for the desktop header, as drawn: key caps and their words. Shown in the sale phase only. */
  hints?: ReactNode
  /** Connection state for the header pill. */
  online?: boolean
  /** Back from the register to the page before it. */
  onBack?: () => void
  count: number
  /** A line asks for more than the stock: Take payment is blocked until the quantity is lowered. */
  stockShort?: boolean
  totalLabel: string
  sheetOpen: boolean
  onSheetOpenChange: (open: boolean) => void
  paymentOpen?: boolean
  onPaymentOpenChange?: (open: boolean) => void
  /** The payment step has settled and shows its receipt: no Items row, the receipt is the whole step. */
  paymentDone?: boolean
  /** The held-list screen: it takes the register's body while it is open. */
  held?: ReactNode
  heldOpen?: boolean
  /** The shift's cash in or out step: it takes the register's body while it is open, and the sale header menu is hidden. */
  shift?: ReactNode
  /** Take payment: from the sale, by F4 or the button. */
  onCharge: () => void
  gridRef?: Ref<HTMLDivElement>
  /** Wide enough for the side column: payment takes the sale's place there; narrower, it takes the sale sheet. */
  wide?: boolean
}

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
const itemsLabel = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`

/**
 * Register layout: the till header, then main on the left and the sale on the right from desktop
 * width. On phones the sale is a bottom sheet opened from the pinned sale bar, and payment and done
 * take that sheet. Phone controls are 44 px, as the phone boards render them (owner ruling 2026-11-18).
 */
export function RegisterLayoutView({
  main, side, payment, status, actions, hints, shortcutHelp, online = true, onBack, count, stockShort = false, totalLabel, sheetOpen, onSheetOpenChange,
  paymentOpen = false, onPaymentOpenChange, paymentDone = false, onCharge, gridRef, wide = true, held, heldOpen = false, shift,
}: RegisterLayoutViewProps) {
  const sale = (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto">{side}</div>
      <div data-register-footer className="space-y-1.5 border-t border-ws-line bg-ws-paper px-4 py-3.5">
        <div className="flex items-baseline justify-between gap-3 text-sm text-ws-ink-2">
          <span>{itemsLabel(count)}</span>
          <span className="truncate tabular-nums">{totalLabel}</span>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[22px] font-bold">Total</span>
          <span className="truncate text-[22px] font-bold tabular-nums">{totalLabel}</span>
        </div>
        <Button
          block
          kbd="F4"
          {...shortcutProps('charge')}
          className="mt-1.5 h-[52px] min-h-[52px] text-[17px] touch:h-[52px] touch:min-h-[52px]"
          disabled={count === 0 || stockShort}
          onClick={onCharge}
        >
          Take payment
        </Button>
      </div>
    </>
  )

  // The payment step keeps the sale header; Items goes back to the sale, and the total stays in view.
  const paymentPanel = payment && (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" data-register-payment>
      <SaleHeader />
      <div className="flex min-h-0 flex-1 flex-col gap-3.5 p-4">
        {!paymentDone && (
          <div className="flex items-center justify-between gap-3">
            <Button variant="quiet" className="h-auto p-0 text-sm font-semibold touch:min-h-11" onClick={() => onPaymentOpenChange?.(false)}>
              <ChevronLeft aria-hidden="true" className="h-4 w-4" /> Items
            </Button>
            <span className="truncate text-[26px] font-bold tabular-nums">{totalLabel}</span>
          </div>
        )}
        {/* The payment component fills the rest of the sheet; its footer action sits at the foot. */}
        <div className="flex min-h-0 flex-1 flex-col [&>*]:flex [&>*]:min-h-0 [&>*]:flex-1 [&>*]:flex-col">{payment}</div>
      </div>
    </div>
  )

  return (
    <div data-register-layout>
      {/* The phone sale bar (or sheet) sits over the bottom navigation; the header menu keeps navigation reachable. */}
      <CoverBottomNav />
      {/* Hints and the ⋯ menu belong to the sale phase only: the held list and cash in or out hide them. */}
      <TillHeader
        status={status}
        actions={shift || heldOpen ? undefined : actions}
        hints={shift || heldOpen ? undefined : hints}
        online={online}
        onBack={onBack ?? goBack}
      />
      {heldOpen && held}
      {shift && <div data-register-shift className="px-4 pb-[90px] pt-6 @min-[861px]/app:pb-6">{shift}</div>}
      <div ref={gridRef} className={cn('grid gap-4 @min-[861px]/app:h-[calc(100dvh_-_var(--register-top,8rem)_-_1rem)] @min-[861px]/app:grid-cols-[minmax(0,1fr)_400px] @min-[861px]/app:gap-0', (heldOpen || shift) && 'hidden')}>
        <div className="min-w-0 space-y-4 pb-[90px] @min-[861px]/app:overflow-y-auto @min-[861px]/app:pb-0" data-register-region="main">{main}</div>
        <aside data-register-region="side" aria-label="Current sale" className="hidden min-w-0 flex-col bg-background @min-[861px]/app:flex @min-[861px]/app:min-h-0 @min-[861px]/app:border-l @min-[861px]/app:border-ws-line">
          {wide && paymentOpen && paymentPanel ? paymentPanel : sale}
        </aside>
      </div>
      {!sheetOpen && !heldOpen && !shift && (
        <div data-register-bar className="fixed inset-x-0 bottom-0 z-40 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] @min-[861px]/app:hidden">
          <button
            type="button"
            aria-label={`Review sale: ${itemsLabel(count)}, total ${totalLabel}`}
            onClick={() => onSheetOpenChange(true)}
            className={cn('flex h-[52px] w-full items-center gap-3 rounded-[14px] bg-ws-ink px-4 text-[15px] font-semibold text-ws-paper shadow-[0_10px_24px_var(--ws-shade-3)]', focusRing)}
          >
            <span className="shrink-0">{itemsLabel(count)}</span>
            <span className="min-w-0 flex-1 truncate text-center tabular-nums">{totalLabel}</span>
            <span className="shrink-0">Review ›</span>
          </button>
        </div>
      )}
      {/* Payment and done take the sale sheet's place on phones, inside the same sheet, as drawn. */}
      <Sheet open={sheetOpen} onOpenChange={onSheetOpenChange}>
        <SheetContent side="bottom" showCloseButton={false} showOverlay={false} aria-label="Current sale" className="mx-auto flex !top-12 !h-auto !max-h-none max-w-lg flex-col overflow-hidden rounded-t-2xl p-0 shadow-[0_-12px_40px_var(--ws-shade-3)]">
          <SheetTitle className="sr-only">Current sale</SheetTitle>
          {/* The sale header holds the chevron-down close, as drawn; the sheet has no scrim over the till header. */}
          {!wide && paymentOpen && paymentPanel ? paymentPanel : sale}
        </SheetContent>
      </Sheet>
      {shortcutHelp}
    </div>
  )
}

export interface TillHeaderProps {
  /** The counter line and shift chip. Desktop only: hidden in the phone header, as drawn. */
  status?: ReactNode
  /** The ⋯ menu. The caller passes it only while a shift is open and a sale is in progress. */
  actions?: ReactNode
  /** Desktop key hints. The caller passes them only in the sale phase. */
  hints?: ReactNode
  online: boolean
  onBack: () => void
}

/**
 * The till header, as the WS-Till board draws it: a full-bleed row with Back, Till, the status line, then
 * the hints, the actions and the connection pill. Back is 44 px; the header is 52 px tall.
 */
export function TillHeader({ status, actions, hints, online, onBack }: TillHeaderProps) {
  return (
    <header data-till-header className="flex h-[52px] min-w-0 shrink-0 items-center gap-3 border-b border-ws-line bg-ws-paper px-4">
      <button type="button" aria-label="Back" onClick={onBack} className={cn('inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-muted', focusRing)}>
        <ChevronLeft aria-hidden="true" className="size-[18px]" />
      </button>
      <strong className="text-base">Till</strong>
      <div className="hidden min-w-0 items-center gap-2 text-sm text-ws-ink-3 @min-[761px]/app:flex" data-register-region="status">{status}</div>
      <div className="ml-auto flex min-w-0 items-center justify-end gap-2" data-register-region="actions">
        {hints && <span className="hidden items-center gap-1 text-xs text-ws-ink-3 @min-[761px]/app:inline-flex">{hints}</span>}
        <Badge tone={online ? 'success' : 'warning'} dot className="h-[26px] px-2.5">{online ? 'Online' : 'Offline'}</Badge>
        {actions}
      </div>
    </header>
  )
}

/**
 * A till screen with no sale in progress (open till, close): the same header, with no ⋯ menu and no hints,
 * and the screen's own body below it.
 */
export function TillScreen({ status, children }: { status?: ReactNode; children: ReactNode }) {
  const online = useOnline()
  return (
    <div data-till-screen>
      <TillHeader status={status} online={online} onBack={goBack} />
      <div className="px-4 pb-[90px] pt-6 @min-[861px]/app:pb-6">{children}</div>
    </div>
  )
}

/** The register's keyboard hints as drawn on desktop. They describe the finder's keys, which the register hosts. */
const HINTS = (
  <>
    <Kbd keys="/" /> search <Kbd keys={['↑', '↓']} /> choose <Kbd keys="↵" /> add <Kbd keys="Esc" /> clear
  </>
)

/** Back goes to the page before the register; with no history of its own, to the workspace. */
function goBack() {
  if (window.history.length > 1) window.history.back()
  else window.location.assign(sitePath('/workspace'))
}

export function RegisterLayout({ main, side, payment, status, actions, shift }: Pick<RegisterLayoutViewProps, 'main' | 'side' | 'payment' | 'status' | 'actions' | 'shift'>) {
  const online = useOnline()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [heldOpen, setHeldOpen] = useState(false)
  const { data: settings } = useSiteSettings()
  const { items, lastAdded, total, increment, decrement, voidLast, settled } = useScopedCart()
  const stockShort = items.some((item) => lineStockShort(item) !== null)
  const gridRef = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState(true)
  const count = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)
  const totalLabel = formatCurrency(total(), settings?.currency || 'KES', resolvePrecision(undefined, settings?.currency_precision))

  useEffect(() => {
    // Size both columns to the viewport below wherever the page places them.
    const measure = () => {
      const grid = gridRef.current
      grid?.style.setProperty('--register-top', `${Math.max(0, grid.getBoundingClientRect().top)}px`)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  useEffect(() => {
    // The side column is shown from 861 px of the register's own width (owner ruling 2026-11-18: below it, the bottom sheet),
    // so the payment placement follows it.
    const grid = gridRef.current
    if (!grid || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setWide(grid.clientWidth >= 861))
    observer.observe(grid)
    return () => observer.disconnect()
  }, [])

  // The sale header opens the held list (which replaces the register body) and closes the phone sheet after a hold.
  const heldControls = useMemo(() => ({
    openHeld: () => { setSheetOpen(false); setHeldOpen(true) },
    closeSheet: () => setSheetOpen(false),
  }), [])
  const money = (value: string) => formatCurrency(value, settings?.currency || 'KES', resolvePrecision(undefined, settings?.currency_precision))

  // Take payment opens the payment step.
  const takePayment = () => {
    if (count === 0) return
    // On phones payment opens inside the sale sheet; on desktop it takes the sale column.
    if (!wide) setSheetOpen(true)
    setPaymentOpen(true)
  }
  const lastLine = lastAdded || lineId(items[items.length - 1] ?? {})
  useRegisterShortcuts({
    charge: takePayment,
    voidLast,
    incrementLast: () => { if (lastLine) increment(lastLine) },
    decrementLast: () => { if (lastLine) decrement(lastLine) },
    help: () => setHelpOpen((open) => !open),
  })

  useEffect(() => {
    // Starting the next sale from the receipt closes the sale and payment sheets.
    const close = () => { setSheetOpen(false); setPaymentOpen(false) }
    window.addEventListener(NEW_SALE_EVENT, close)
    return () => window.removeEventListener(NEW_SALE_EVENT, close)
  }, [])

  useEffect(() => {
    // Esc leaves the payment step when it sits in the side column (on phones the sheet closes itself).
    if (!paymentOpen || !wide) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"]')) setPaymentOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [paymentOpen, wide])

  return (
    <HeldScreenContext.Provider value={heldControls}>
    <RegisterLayoutView
      held={<HeldScreen money={money} onBack={() => setHeldOpen(false)} />}
      shortcutHelp={<ShortcutHelp open={helpOpen} onOpenChange={setHelpOpen} />}
      heldOpen={heldOpen}
      main={main}
      side={side}
      payment={payment}
      status={status}
      actions={actions}
      shift={shift}
      paymentDone={settled}
      count={count}
      stockShort={stockShort}
      totalLabel={totalLabel}
      sheetOpen={sheetOpen}
      onSheetOpenChange={setSheetOpen}
      paymentOpen={paymentOpen}
      onPaymentOpenChange={setPaymentOpen}
      gridRef={gridRef}
      onCharge={takePayment}
      wide={wide}
      hints={HINTS}
      online={online}
      onBack={goBack}
    />
    </HeldScreenContext.Provider>
  )
}
