import { cn } from '@/lib/utils'

// A task with a known total: install, import, a required-fields count. Say what is happening in the label,
// and use note for "you can leave" when the work carries on in the background. Unknown length: use a skeleton.
export function Progress({ label, value, max = 100, valueText, note, size = 'sm', indeterminate = false, className }: {
  label: string
  value: number
  max?: number
  valueText?: string
  note?: string
  size?: 'sm' | 'lg'
  /** Work whose length is unknown and cannot be reported: the bar pulses and carries no value. */
  indeterminate?: boolean
  className?: string
}) {
  const fraction = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0
  const shown = indeterminate ? (valueText ?? 'Working') : (valueText ?? `${Math.round(fraction * 100)}%`)
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <strong className="font-bold">{label}</strong>
        <span className="tabular-nums text-ws-ink-3">{shown}</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={indeterminate ? undefined : max}
        aria-valuenow={indeterminate ? undefined : value}
        aria-valuetext={shown}
        className={cn('w-full overflow-hidden rounded-full bg-ws-line-faint', size === 'lg' ? 'h-2' : 'h-1.5')}
      >
        <div
          className={cn('h-full origin-left rounded-full bg-ws-accent transition-transform duration-300 ease-[cubic-bezier(.23,1,.32,1)]', indeterminate && 'animate-pulse motion-reduce:animate-none')}
          style={{ transform: `scaleX(${indeterminate ? 1 : fraction})` }}
        />
      </div>
      {note && <p className="m-0 text-[13px] text-ws-ink-3">{note}</p>}
    </div>
  )
}
