import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface SegmentedOption<T extends string> {
  value: T
  /** Visible text: one or two words. */
  label?: ReactNode
  /** Icon-only segments: pass the icon as label, and ariaLabel (also used as the tooltip). */
  ariaLabel?: string
}

export interface SegmentedControlProps<T extends string> {
  /** Accessible name of the group, for example "Theme". */
  label: string
  /** 2 to 5 options. More than 5: use a select. */
  options: readonly SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  fullWidth?: boolean
  className?: string
  /** Classes for each segment, for a control that is sized differently from the default. */
  itemClassName?: string
}

const segmentBase =
  'inline-flex min-h-8 min-w-8 items-center justify-center rounded-md px-2.5 text-[13px] font-semibold text-ws-ink touch:min-h-11 touch:min-w-11 [transition:background-color_120ms_cubic-bezier(.23,1,.32,1),box-shadow_120ms_cubic-bezier(.23,1,.32,1)] motion-reduce:transition-none'

/**
 * Switches between 2 to 5 views or modes of the same content (Month, Week, Day; theme; density).
 * Roving tabindex: Tab enters on the checked segment, Left/Right/Up/Down move and select (wrapping),
 * Home and End select the first and last. Never page navigation.
 */
export function SegmentedControl<T extends string>({ label, options, value, onChange, fullWidth = false, className, itemClassName }: SegmentedControlProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const checkedIndex = Math.max(0, options.findIndex((option) => option.value === value))

  const select = (index: number) => {
    const next = options[index]
    if (!next) return
    onChange(next.value)
    refs.current[index]?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const count = options.length
    const moves: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }
    if (event.key in moves) {
      event.preventDefault()
      select((checkedIndex + moves[event.key] + count) % count)
    } else if (event.key === 'Home') {
      event.preventDefault()
      select(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      select(count - 1)
    }
  }

  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className={cn('gap-0.5 rounded-lg bg-ws-surface-2 p-0.5', fullWidth ? 'flex w-full' : 'inline-flex', className)}>
      {options.map((option, index) => {
        const checked = index === checkedIndex
        return (
          <button
            key={option.value}
            ref={(element) => {
              refs.current[index] = element
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={option.ariaLabel}
            title={option.ariaLabel}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={cn(segmentBase, fullWidth && 'flex-1', itemClassName, checked ? 'bg-ws-paper shadow-[0_1px_2px_var(--ws-shade-2)]' : 'bg-transparent')}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
