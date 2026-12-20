import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface ChoiceCardOption<T extends string> {
  value: T
  /** The option itself, for example "Customers". */
  title: ReactNode
  /** What the option means for the person choosing it. */
  description?: ReactNode
}

export interface ChoiceCardsProps<T extends string> {
  /** Accessible name of the group, for example "What are you importing?". */
  label: string
  /** 2 to 4 options that need a sentence each. Short labels use a segmented control. */
  options: readonly ChoiceCardOption<T>[]
  value: T | null
  onChange: (value: T) => void
  disabled?: boolean
  className?: string
}

const MOVE_KEYS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

// Picks one of a few options that each need a sentence. A radio group: Tab enters
// on the chosen card (roving tabindex), arrows move and select (wrapping), Home and
// End select the first and last card. Native buttons, so Enter and Space work too.
export function ChoiceCards<T extends string>({ label, options, value, onChange, disabled = false, className }: ChoiceCardsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const checkedIndex = options.findIndex((option) => option.value === value)
  const tabIndexOf = (index: number) => (index === (checkedIndex < 0 ? 0 : checkedIndex) ? 0 : -1)

  const select = (index: number) => {
    const next = options[index]
    if (!next || disabled) return
    onChange(next.value)
    refs.current[index]?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const count = options.length
    const current = checkedIndex < 0 ? 0 : checkedIndex
    if (event.key in MOVE_KEYS) {
      event.preventDefault()
      select((current + MOVE_KEYS[event.key] + count) % count)
    } else if (event.key === 'Home') {
      event.preventDefault()
      select(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      select(count - 1)
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onKeyDown={onKeyDown}
      className={cn('grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2.5', className)}
    >
      {options.map((option, index) => {
        const checked = option.value === value
        return (
          <button
            key={option.value}
            ref={(element) => {
              refs.current[index] = element
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={tabIndexOf(index)}
            disabled={disabled}
            onClick={() => select(index)}
            className={cn(
              'flex flex-col gap-1 rounded-ws-card border-[1.5px] p-3.5 text-left text-ws-ink transition-[border-color,background-color] duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ws-ink disabled:cursor-not-allowed disabled:opacity-50 touch:min-h-11',
              checked ? 'border-ws-ink bg-ws-sel' : 'border-ws-line bg-ws-paper',
            )}
          >
            <strong className="text-sm">{option.title}</strong>
            {option.description && <span className="text-[13px] text-ws-ink-3">{option.description}</span>}
          </button>
        )
      })}
    </div>
  )
}
