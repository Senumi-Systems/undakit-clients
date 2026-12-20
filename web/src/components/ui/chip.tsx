import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { DesignIcon } from './design-icon'

export interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'type'> {
  /** Toggle state: the chip is a filter that is on. */
  pressed: boolean
  /** Optional count after the label, for example the rows a quick filter keeps. */
  count?: number
  /** 32 px by default; 30 px in dense rows such as the date picker presets. */
  size?: 'default' | 'sm'
  children: ReactNode
}

const chipBase =
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-semibold text-ws-ink shrink-0 transition-[background-color,border-color] duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ws-ink  disabled:cursor-not-allowed disabled:opacity-50 touch:min-h-11'

// A toggle: a quick filter above a list, or a choice inside the filter builder.
// It is a native button, so Enter and Space toggle it; aria-pressed says which state it is in.
export function Chip({ pressed, count, size = 'default', className, children, ...props }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      {...props}
      className={cn(
        chipBase,
        size === 'sm' ? 'min-h-[30px] px-2.5 text-xs' : 'h-8 px-2.5 text-[13px]',
        pressed ? 'border-ws-accent bg-ws-sel' : 'border-ws-line-2 bg-ws-paper',
        className,
      )}
    >
      {children}
      {count !== undefined && <span className="font-medium text-ws-ink-3">{count}</span>}
    </button>
  )
}

export interface AppliedChipProps {
  /** The rule as a sentence, for example "Owes is more than KES 1,000". */
  text: string
  /** Opens the filter builder on this rule. */
  onOpen: () => void
  onRemove: () => void
  className?: string
}

// A removable rule: the text opens the builder, the round × removes the rule.
// Full text goes in the title, so a truncated sentence can still be read.
export function AppliedChip({ text, onOpen, onRemove, className }: AppliedChipProps) {
  return (
    <span className={cn('inline-flex h-8 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border border-ws-accent bg-ws-sel pl-2.5 pr-1 text-[13px] font-semibold text-ws-ink touch:h-11 @max-[760px]/ws:h-11', className)}>
      <button
        type="button"
        title={text}
        onClick={onOpen}
        className="max-w-[220px] truncate rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ws-ink"
      >
        {text}
      </button>
      <button
        type="button"
        aria-label={`Remove filter ${text}`}
        onClick={onRemove}
        className="grid size-6 touch:size-11 place-items-center rounded-full text-ws-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ws-ink"
      >
        <DesignIcon name="close" size={12} />
      </button>
    </span>
  )
}
