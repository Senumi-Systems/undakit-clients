import { cn } from '@/lib/utils'
import { printedKeyName } from './kbd-keys'

export interface KbdProps {
  /** One key as a string, or a list of keys rendered as one cap each (for example ['Ctrl', 'K']). */
  keys: string[] | string
  /** Inside a primary or danger button: transparent cap with a paper outline. */
  inverse?: boolean
  /** Keep the hint in the accessibility tree. Leave off when the action already has aria-keyshortcuts. */
  announce?: boolean
  className?: string
}

// Caps are 20 px high, mono 12 px, gap 4 px. Hidden on phones and touch, where no keyboard is attached. Not focusable.
export function Kbd({ keys, inverse = false, announce = false, className }: KbdProps) {
  const list = Array.isArray(keys) ? keys : [keys]
  return (
    <span aria-hidden={announce ? undefined : 'true'} className={cn('inline-flex items-center gap-1 hidden tablet:inline-flex touch:!hidden', className)}>
      {list.map((key) => (
        <kbd
          key={key}
          className={cn(
            'inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border px-[5px] font-mono text-xs whitespace-nowrap',
            inverse ? 'border-[var(--ws-paper-35)] bg-transparent text-current' : 'border-ws-line-2 bg-ws-surface-2 text-ws-ink-3',
          )}
        >
          {printedKeyName(key)}
        </kbd>
      ))}
    </span>
  )
}
