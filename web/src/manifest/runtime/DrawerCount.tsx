import { Input } from '@/components/ui/input'
import { formatDisplayNumber } from '@/lib/formatters'
import { formatCurrency } from '@/lib/site-settings'
import { drawerLine, type Denomination, type DrawerCounts } from './drawer-count'

export interface DrawerCountProps {
  /** Accessible name of the table, for example "Opening float by note and coin". */
  label: string
  /** Prefix for the count inputs' ids. Two tables on one page need two prefixes. */
  idPrefix: string
  /** Largest first, as the Engine returns them. */
  denominations: Denomination[]
  quantities: DrawerCounts
  onChange: (quantities: DrawerCounts) => void
  /** Exact decimal text of the total, from drawerTotal(). */
  total: string
  currency: string
  precision?: number
  /** The first count input takes focus when the table appears (the close count does this, as drawn). */
  autoFocusFirst?: boolean
}

const count = (text: string) => Number(text.replace(/\D/g, '')) || 0

/** Note and coin table: one count per denomination, the line value, and the total. Phone size is 44 px. */
export function DrawerCount({ label, idPrefix, denominations, quantities, onChange, total, currency, precision, autoFocusFirst }: DrawerCountProps) {
  const money = (value: string) => formatCurrency(value, currency, precision)
  // Line values carry no currency, as the boards draw them; the total does.
  const lineValue = (value: string) => formatDisplayNumber(value)
  return (
    <div role="group" aria-label={label} className="flex flex-col overflow-hidden rounded-xl border bg-background">
      <div aria-hidden="true" className="grid grid-cols-[1fr_88px_92px] gap-2.5 bg-muted px-3 py-2 text-xs font-semibold text-muted-foreground">
        <span>Note or coin</span><span className="text-right">How many</span><span className="text-right">Value</span>
      </div>
      {denominations.map((denomination, index) => {
        const id = `${idPrefix}-${denomination.value}`
        const quantity = quantities[denomination.value] ?? 0
        return (
          <div key={denomination.value} className="grid grid-cols-[1fr_88px_92px] items-center gap-2.5 border-t px-3 py-1">
            <label htmlFor={id} className="text-[15px] font-semibold tabular-nums">
              {Number(denomination.value).toLocaleString()} <span className="text-xs font-normal text-muted-foreground">{denomination.kind}</span>
            </label>
            <Input
              id={id}
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              autoFocus={autoFocusFirst && index === 0}
              value={quantity ? String(quantity) : ''}
              onChange={(event) => onChange({ ...quantities, [denomination.value]: count(event.target.value) })}
              className="h-11 text-right text-[17px] font-semibold tabular-nums"
            />
            <span className="text-right tabular-nums text-muted-foreground">{lineValue(drawerLine(denomination.value, quantity))}</span>
          </div>
        )
      })}
      <div className="flex justify-between border-t px-3 py-3 text-lg font-bold tabular-nums">
        <span>Total</span>
        <span aria-live="polite">{money(total)}</span>
      </div>
    </div>
  )
}
