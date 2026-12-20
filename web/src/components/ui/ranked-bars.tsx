import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { fullValue, shortValue, type ValueUnit } from './bar-chart-model'

export interface RankedRow {
  key: string
  label: string
  value: number
}

export interface RankedBarsProps {
  /** Accessible name of the list, for example "Best sellers". */
  label: string
  /** Already ranked, largest first. Bars scale to the largest row. */
  rows: readonly RankedRow[]
  /** ISO currency code, from site settings. */
  currency: string
  /** Decimal places for the full amount in the screen reader name. */
  precision?: number | null
  /** Money (default) formats values in the currency; count formats plain numbers. */
  unit?: ValueUnit
  selectedKey?: string | null
  /** Makes each row a button; called with the row key on click or Enter. */
  onSelect?: (key: string) => void
  loading?: boolean
  /** Shown in place of the rows when there are none. */
  empty?: ReactNode
}

const SKELETON_ROWS = 5

// Top-N bars: a name, a bar scaled to the largest row, and the value in short
// money. A row is a button when onSelect is given; its name carries the full amount.
export function RankedBars({ label, rows, currency, precision, unit = 'money', selectedKey = null, onSelect, loading = false, empty }: RankedBarsProps) {
  if (loading) {
    return (
      <div aria-busy="true" className="flex flex-col gap-2">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <span key={index} data-skel="" aria-hidden="true" className="block h-9 w-full rounded-md" />
        ))}
      </div>
    )
  }
  if (rows.length === 0) return <div className="text-sm text-ws-ink-3">{empty}</div>

  const max = Math.max(...rows.map((row) => row.value), 0)
  return (
    <ul aria-label={label} className="flex flex-col gap-1">
      {rows.map((row) => {
        const selected = row.key === selectedKey
        const width = max > 0 ? (row.value / max) * 100 : 0
        const content = (
          <>
            <span className="flex items-baseline gap-3 text-[13px]">
              <span className="min-w-0 flex-1 break-words">{row.label}</span>
              <span className="shrink-0 tabular-nums text-ws-ink-2">{shortValue(row.value, currency, unit)}</span>
            </span>
            <span aria-hidden="true" className="block h-1.5 w-full overflow-hidden rounded-full bg-ws-line-faint">
              <span className="block h-full rounded-full bg-ws-accent transition-[width] duration-300 ease-[cubic-bezier(.23,1,.32,1)] motion-reduce:transition-none" style={{ width: `${width}%` }} />
            </span>
          </>
        )
        const rowClass = cn('flex w-full flex-col gap-1 rounded-lg px-1 py-1.5 text-left text-ws-ink', selected ? 'bg-ws-sel' : 'bg-transparent')
        return (
          <li key={row.key}>
            {onSelect ? (
              <button type="button" aria-label={`${row.label}: ${fullValue(row.value, currency, precision, unit)}. Select to see the records.`} onClick={() => onSelect(row.key)} className={cn(rowClass, 'cursor-pointer hover:bg-ws-surface-2')}>
                {content}
              </button>
            ) : (
              <div className={rowClass}>{content}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
