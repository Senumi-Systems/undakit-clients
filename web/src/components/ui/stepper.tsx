import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * A short flow shown as numbered pills: done steps tick, the current step fills in ink and
 * carries aria-current="step". Not interactive: the steps are shown, not chosen.
 */
export function Stepper({ label, steps, current }: { label: string; steps: readonly string[]; current: number }) {
  return (
    <ol aria-label={label} className="m-0 flex list-none flex-wrap gap-1.5 p-0">
      {steps.map((step, index) => {
        const done = index < current
        const active = index === current
        return (
          <li
            key={step}
            aria-current={active ? 'step' : undefined}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold',
              active ? 'bg-ws-ink text-ws-paper' : done ? 'bg-ws-surface-2 text-ws-ink' : 'bg-ws-surface-2 text-ws-ink-3',
            )}
          >
            <span
              className={cn(
                'grid size-[18px] place-items-center rounded-full text-[11px]',
                active ? 'bg-ws-paper text-ws-ink' : done ? 'bg-ws-success-tint text-ws-success-ink' : 'bg-ws-paper',
              )}
              aria-hidden="true"
            >
              {done ? <Check className="size-3" /> : index + 1}
            </span>
            <span>{step}</span>
          </li>
        )
      })}
    </ol>
  )
}
