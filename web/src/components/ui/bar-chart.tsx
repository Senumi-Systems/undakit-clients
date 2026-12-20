import { useState, type ReactNode } from 'react'
import { parseDateValue } from './date-value'
import { axisLabels, axisTicks, axisTop, barAriaLabel, dayText, fullValue, shortValue, type ValueUnit } from './bar-chart-model'
import { cn } from '@/lib/utils'

export interface BarDatum {
  /** Calendar day, yyyy-MM-dd. */
  date: string
  value: number
  /** The period before, same day span. Given on every datum or none; a second series and legend appear when given. */
  before?: number
}

export interface BarChartProps {
  /** Accessible name of the chart, for example "Sales by day". */
  label: string
  data: readonly BarDatum[]
  /** ISO currency code, from site settings. */
  currency: string
  /** Decimal places for full amounts (tooltip, screen reader). From field or site precision. */
  precision?: number | null
  /** Money (default) formats values in the currency; count formats plain numbers. */
  unit?: ValueUnit
  /** Index of the bar the person picked, drawn in ink. */
  selectedIndex?: number | null
  /** Makes each bar a button; called with the bar index on click or Enter. */
  onSelect?: (index: number) => void
  loading?: boolean
  /** Shown in place of the chart when there is no data: a title and a hint. */
  empty?: ReactNode
  /** Plot height in px. */
  height?: number
}

const AXIS_WIDTH = 52
const GAP_WIDE = 8
const GAP_NARROW = 2
const WIDE_LIMIT = 14
// A bar is never thinner than 4 px, so a long series stays readable; a non-zero value is at least 2 px tall.
const BAR_MIN_WIDTH = 'min-w-1'

// The height of a bar as a share of the axis top: zero draws nothing, any value draws at least a hairline.
function barHeight(value: number, top: number): string {
  if (value <= 0) return '0px'
  return `max(2px, ${String((value / top) * 100)}%)`
}

// Vertical bars for amounts over days or between items. The y axis starts at zero
// and rounds its top to a step; bars are the period (accent) and the period before
// (grey); a bar is a button when onSelect is given; the full amount shows on hover and focus.
export function BarChart({ label, data, currency, precision, unit = 'money', selectedIndex = null, onSelect, loading = false, empty, height = 200 }: BarChartProps) {
  const [active, setActive] = useState<number | null>(null)
  const hasBefore = data.some((datum) => datum.before !== undefined)
  const gap = data.length > WIDE_LIMIT ? GAP_NARROW : GAP_WIDE
  // A week of bars is drawn wider than a month of them.
  const barWidth = data.length <= 7 ? 'max-w-[28px]' : 'max-w-[18px]'

  if (loading) {
    return (
      <div aria-busy="true" className="flex flex-col gap-2">
        <span data-skel="" aria-hidden="true" className="block w-full rounded-md" style={{ height }} />
      </div>
    )
  }
  if (data.length === 0) {
    return <div className="grid place-items-center rounded-[10px] border border-dashed border-ws-line-strong p-4 text-center" style={{ height }}>{empty}</div>
  }

  const top = axisTop(Math.max(...data.map((datum) => Math.max(datum.value, datum.before ?? 0))))
  const dates = data.map((datum) => parseDateValue(datum.date, 'date'))
  const labels = axisLabels(dates)

  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      {hasBefore && (
        <div className="flex justify-end gap-2.5 text-xs text-ws-ink-3">
          <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2 rounded-[2px] bg-ws-accent" />This period</span>
          <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2 rounded-[2px] bg-ws-line-strong" />Before</span>
        </div>
      )}
      <div className="grid gap-y-1" style={{ gridTemplateColumns: `${AXIS_WIDTH}px 1fr` }}>
        <div className="flex flex-col justify-between pr-1.5 text-right text-[11px] text-ws-ink-3" style={{ height }}>
          {axisTicks(top).map((tick) => <span key={tick}>{tick ? shortValue(tick, currency, unit) : '0'}</span>)}
        </div>
        <div className="relative flex items-end border-b border-ws-line" style={{ height, gap }}>
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 border-t border-ws-line-faint" />
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-ws-line-faint" />
          {data.map((datum, index) => {
            const date = dates[index]
            const day = date ? dayText(date) : datum.date
            const amount = fullValue(datum.value, currency, precision, unit)
            const before = datum.before === undefined ? undefined : fullValue(datum.before, currency, precision, unit)
            const name = onSelect ? `${day}: ${amount}. Select to see the records.` : barAriaLabel(day, amount, before)
            const selected = index === selectedIndex
            const column = cn('relative flex h-full min-w-0 flex-1 items-end justify-center gap-px rounded-t-[4px] p-0 text-left', selected ? 'bg-ws-sel' : 'bg-transparent', onSelect && 'cursor-pointer')
            const bars = (
              <>
                {datum.before !== undefined && <span aria-hidden="true" className={cn('block w-full max-w-3 rounded-t-[3px] bg-ws-line-strong transition-[height] duration-300 ease-[cubic-bezier(.23,1,.32,1)] motion-reduce:transition-none', BAR_MIN_WIDTH)} style={{ height: barHeight(datum.before, top) }} />}
                <span aria-hidden="true" className={cn('block w-full ' + barWidth + ' ' + BAR_MIN_WIDTH + ' rounded-t-[3px] transition-[height] duration-300 ease-[cubic-bezier(.23,1,.32,1)] motion-reduce:transition-none', selected ? 'bg-ws-ink' : 'bg-ws-accent')} style={{ height: barHeight(datum.value, top) }} />
                {active === index && (
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-md border border-ws-line bg-ws-paper px-2 py-1 text-xs text-ws-ink shadow-[0_4px_12px_var(--ws-shade-2)]">
                    <span className="block font-semibold">{day}</span>
                    <span className="block tabular-nums">{amount}</span>
                    {before !== undefined && <span className="block tabular-nums text-ws-ink-3">Before {before}</span>}
                  </span>
                )}
              </>
            )
            const hover = { onMouseEnter: () => setActive(index), onMouseLeave: () => setActive(null), onFocus: () => setActive(index), onBlur: () => setActive(null) }
            if (onSelect) {
              return (
                <button key={datum.date} type="button" aria-label={name} onClick={() => onSelect(index)} className={column} {...hover}>
                  {bars}
                </button>
              )
            }
            return (
              <div key={datum.date} role="img" aria-label={name} className={column} {...hover}>
                {bars}
              </div>
            )
          })}
        </div>
        <span />
        <div className="flex text-[11px] text-ws-ink-3" style={{ gap }}>
          {data.map((datum, index) => (
            <span key={datum.date} className="relative min-w-0 flex-1">
              {/* The label centres on its bar and may run past its own slot, as long as the bars beside it are empty. */}
              {labels[index] && <span className="absolute top-0 left-1/2 -translate-x-1/2 whitespace-nowrap">{labels[index]}</span>}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
