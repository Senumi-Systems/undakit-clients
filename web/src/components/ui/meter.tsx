import { cn } from '@/lib/utils'
import { formatDisplayNumber } from '@/lib/formatters'

// Use against a plan limit: records, workspaces, storage. Not for task progress (use Progress).
// used null = not measured yet (dashed box, no bar). limit null = no limit (value only, no bar).
// Near is 80 % and up (amber). Over draws red with "Over by N unit" in the footnote.
export interface MeterProps {
  label: string
  used: number | null
  limit: number | null
  unit: string
  footnote?: string
  stale?: boolean
  className?: string
}

function meterFill(used: number, limit: number): 'normal' | 'near' | 'over' {
  if (used > limit) return 'over'
  if (used >= limit * 0.8) return 'near'
  return 'normal'
}

const fillClass = { normal: 'bg-ws-action', near: 'bg-ws-amber-ink', over: 'bg-ws-red' } as const

export function Meter({ label, used, limit, unit, footnote, stale = false, className }: MeterProps) {
  const number = (value: number) => formatDisplayNumber(value)
  if (used === null) {
    return (
      <div className={cn('flex flex-col gap-1.5 rounded-ws-card border border-dashed border-ws-line-strong p-3', className)}>
        <strong className="text-sm font-bold">{label}</strong>
        {footnote && <span className={cn('text-xs', stale ? 'text-ws-amber-ink' : 'text-ws-ink-3')}>{footnote}</span>}
      </div>
    )
  }
  const value = limit === null ? `${number(used)} ${unit}` : `${number(used)} of ${number(limit)} ${unit}`
  const state = limit === null ? null : meterFill(used, limit)
  const over = limit !== null && used > limit ? `Over by ${number(used - limit)} ${unit}` : null
  const fraction = limit === null || limit === 0 ? 0 : Math.min(1, used / limit)
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <strong className="font-bold">{label}</strong>
        <span className="tabular-nums text-ws-ink-2">{value}</span>
      </div>
      {limit !== null && state && (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={used}
          aria-valuetext={value}
          className="h-2 w-full overflow-hidden rounded-full bg-ws-line-faint"
        >
          <div className={cn('h-full origin-left rounded-full transition-transform duration-300 ease-[cubic-bezier(.23,1,.32,1)]', fillClass[state])} style={{ transform: `scaleX(${fraction})` }} />
        </div>
      )}
      {(over || footnote) && (
        <span className={cn('text-xs', over ? 'text-ws-red-ink' : stale ? 'text-ws-amber-ink' : 'text-ws-ink-3')}>
          {[over, footnote].filter(Boolean).join(' · ')}
        </span>
      )}
    </div>
  )
}
