import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { KPI_TILE_CONTAINER, KPI_VALUE_CLASS, kpiChangeLine, kpiToneClass, splitValue, type KpiChangeUnit } from './kpi-model'

// A change from the period before. `null` is no comparison to make ("—"), never a zero change.
type KpiChange =
  | { change: number; unit?: KpiChangeUnit; comparedWith?: string }
  | { change: null; unit?: undefined; comparedWith?: undefined }
  | { change?: undefined; unit?: undefined; comparedWith?: undefined }

export type KpiTileProps = {
  label: string
  /** The number, already formatted. */
  value: string
  /** Period name shown in place of a change when there is no change to show: "7 days". */
  rangeName?: string
  note?: string
  /** Makes the whole tile a button that opens the records behind it. */
  onDrill?: () => void
  loading?: boolean
  /** Which way is good for this number: a change in that direction takes the success colour. Default up. */
  good?: 'up' | 'down'
} & KpiChange

const frame = `${KPI_TILE_CONTAINER} flex min-w-0 flex-col gap-0.5 rounded-ws-card border border-ws-line bg-ws-paper px-3.5 py-3 text-left text-ws-ink`

// The number, one line: its currency code at 14 px beside it, the number at 18 px or 22 px in a wide tile.
function KpiValue({ value }: Readonly<{ value: string }>) {
  const { code, number } = splitValue(value)
  return (
    <span data-one-line="" className={KPI_VALUE_CLASS}>
      {code !== null && <span className="text-sm font-semibold text-ws-ink-2">{code}</span>}
      <span>{number}</span>
    </span>
  )
}

// One number that matters, with how it changed. The change names what it is compared with; a null change says there is
// no earlier data to compare with.
export function KpiTile({ label, value, rangeName, note, onDrill, loading = false, good = 'up', change, comparedWith, unit }: KpiTileProps) {
  const changeId = useId()
  if (loading) {
    return (
      <div aria-busy="true" className={frame}>
        <span className="text-xs font-semibold text-ws-ink-3">{label}</span>
        <span data-skel="" aria-hidden="true" className="my-1 block h-6 w-3/5 rounded-md" />
        <span data-skel="" aria-hidden="true" className="block h-3 w-2/5 rounded-md" />
      </div>
    )
  }
  const line = typeof change === 'number' ? kpiChangeLine(change, comparedWith, unit) : null
  const body: ReactNode = (
    <>
      <span className="text-xs font-semibold text-ws-ink-3">{label}</span>
      <KpiValue value={value} />
      {line && (
        <span id={changeId} className={cn('text-xs font-semibold whitespace-nowrap', kpiToneClass(line, good))}>
          {line.text}
        </span>
      )}
      {change === null && <span id={changeId} className="text-xs font-semibold whitespace-nowrap text-ws-ink-3">No earlier data</span>}
      {!line && change !== null && rangeName && <span id={changeId} className="text-xs font-semibold text-ws-ink-3">{rangeName}</span>}
      {note && <span className="text-xs text-ws-ink-3">{note}</span>}
    </>
  )
  if (onDrill) {
    return (
      <button type="button" onClick={onDrill} aria-label={`${label}, ${value}`} aria-describedby={line || change === null || rangeName ? changeId : undefined} className={cn(frame, 'cursor-pointer hover:border-ws-line-strong')}>
        {body}
      </button>
    )
  }
  return <div className={frame}>{body}</div>
}
