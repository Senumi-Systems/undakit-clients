import { useEffect, useRef } from 'react'
import { Check } from 'lucide-react'
import type { ReceiptSnapshot } from '@/lib/receipt-store'
import { useAuthStore } from '@/lib/auth-store'
import { cashTendered, MANUAL_METHOD } from '@/lib/tender'
import { useTenantExperience } from '@/lib/tenant-experience'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { formatDisplayNumber } from '@/lib/formatters'
import { Button } from './StudioPrimitives'

const positive = (value: string) => /[1-9]/.test(value) && !value.startsWith('-')
const INTERACTIVE = 'button, a, select, textarea, [contenteditable="true"]'
/** A control or a field with text owns the N key: N is typed or scanned there, not a shortcut. */
const ownsKey = (target: EventTarget | null) => target instanceof Element && (Boolean(target.closest(INTERACTIVE)) || (target instanceof HTMLInputElement && target.value !== ''))

/** 24-hour day and time of the sale, as the receipt shows them. */
function stamp(at: string): string {
  const when = new Date(at)
  if (!at || Number.isNaN(when.getTime())) return ''
  const day = when.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const time = when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
  return `${day} ${time}`
}

/**
 * The sale's receipt on screen, as the WS-Till board draws it: the paid line with the change, the shop
 * name, the sale number and time, the cashier's name, the lines, the total, the cash handed over and the
 * change. There is no print or share action: the pilot has no printer. "New sale" is the primary action,
 * takes focus, and N starts the next sale.
 */
export default function SaleReceipt({ receipt, doneLabel = 'New sale', onDone }: { receipt: ReceiptSnapshot; doneLabel?: string; onDone: () => void }) {
  const { data: settings } = useSiteSettings()
  const money = (value: string) => formatCurrency(value, settings?.currency || 'KES', resolvePrecision(undefined, settings?.currency_precision))
  const done = useRef<HTMLButtonElement>(null)
  const change = positive(receipt.change)
  const cashier = useAuthStore((state) => state.user?.full_name ?? '')
  const shop = useTenantExperience().branding.app_name
  // The change is given from the cash, so the cash line shows the cash handed over: the applied amount plus the change.
  const cashIndex = receipt.payments.findIndex((line) => line.method !== MANUAL_METHOD)
  const paidAmount = (index: number, amount: string) => (index === cashIndex && change ? cashTendered(amount, receipt.change) : amount)

  useEffect(() => {
    done.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      if (event.key.toLowerCase() === 'n' && !ownsKey(event.target) && !event.ctrlKey && !event.metaKey) onDone()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onDone])

  return (
    <section aria-label="Receipt" className="flex flex-col items-center gap-4">
      <div role="status" className="flex w-full items-center gap-2.5 rounded-xl bg-ws-success-tint px-3.5 py-3 text-sm font-bold text-ws-success-ink">
        <Check aria-hidden="true" className="size-5 shrink-0" />
        <span>{`Paid. Give ${money(receipt.change || '0')} change.`}</span>
      </div>
      {/* TODO(design-data): the tenant address on the receipt. Studio has no address field yet (no ticket), so it is omitted. */}
      <article className="w-[312px] max-w-full space-y-2.5 rounded border border-ws-line bg-white px-4 py-[18px] font-mono text-xs leading-[1.6] text-ws-ink shadow-[0_8px_24px_var(--ws-shade-2)]">
        {shop && <p className="m-0 border-b border-dashed border-ws-line-2 pb-2.5 text-center text-[13px] font-semibold">{shop}</p>}
        <header className="flex justify-between gap-2">
          <span className="font-semibold">{receipt.reference}</span>
          <span className="tabular-nums">{stamp(receipt.at)}</span>
        </header>
        {cashier && <p className="m-0">{`Served by ${cashier}`}</p>}
        <ul className="m-0 list-none space-y-0.5 border-y border-dashed border-ws-line-2 py-2 p-0">
          {receipt.lines.map((line, index) => (
            <li key={index} className="flex justify-between gap-2">
              <span className="min-w-0 truncate">{line.quantity} x {line.label}</span>
              <span className="tabular-nums">{formatDisplayNumber(line.amount)}</span>
            </li>
          ))}
        </ul>
        <div className="flex justify-between gap-2 text-sm font-semibold">
          <span>TOTAL</span>
          <span data-testid="receipt-total" className="tabular-nums">{money(receipt.total)}</span>
        </div>
        <ul className="m-0 list-none space-y-0.5 p-0">
          {receipt.payments.map((line, index) => (
            <li key={index} className="flex justify-between gap-2">
              <span>{line.method.toUpperCase()}</span>
              <span className="tabular-nums">{formatDisplayNumber(paidAmount(index, line.amount))}</span>
            </li>
          ))}
          {change && (
            <li className="flex justify-between gap-2">
              <span>CHANGE</span>
              <span data-testid="tender-change" className="tabular-nums">{formatDisplayNumber(receipt.change)}</span>
            </li>
          )}
        </ul>
        <p className="m-0 border-t border-dashed border-ws-line-2 pt-2 text-center">Asante! Karibu tena.</p>
      </article>
      <Button ref={done} type="button" className="h-[52px] min-h-[52px] w-full text-[17px]" onClick={onDone}>{doneLabel}</Button>
    </section>
  )
}
