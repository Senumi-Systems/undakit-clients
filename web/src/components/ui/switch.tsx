import { useState, type InputHTMLAttributes, type Ref } from 'react'
import { cn } from '@/lib/utils'

export interface SwitchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size' | 'onChange' | 'defaultChecked'> {
  ref?: Ref<HTMLInputElement>
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
}

// A setting that takes effect when it changes. It saves on change, so never put
// it in a form with a Save button: use a Checkbox there. Name the setting with
// aria-label or a wrapping label; the state is never read out as "On" or "Off".
// The native input covers the whole control, so a click or tap anywhere on the
// track toggles it, and the 44 px touch target is the input's own box.
export function Switch({ className, checked, defaultChecked = false, onCheckedChange, disabled, ...props }: SwitchProps) {
  const [inner, setInner] = useState(defaultChecked)
  const on = checked ?? inner
  return (
    <span className={cn('relative inline-flex h-6 w-10 shrink-0 align-middle has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50', className)}>
      <input
        {...props}
        type="checkbox"
        role="switch"
        aria-checked={on}
        checked={on}
        disabled={disabled}
        onChange={(event) => {
          if (checked === undefined) setInner(event.target.checked)
          onCheckedChange?.(event.target.checked)
        }}
        className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-pointer appearance-none opacity-0 touch:-inset-2.5 touch:h-auto touch:w-auto disabled:cursor-not-allowed"
      />
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0 rounded-full transition-colors duration-[120ms] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ws-ink',
          on ? 'bg-ws-accent' : 'bg-ws-line-strong',
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-[2px] left-[2px] size-5 rounded-full bg-ws-paper shadow-[0_1px_2px_var(--ws-shade-2)] transition-transform duration-[120ms] motion-reduce:transition-none',
          on && 'translate-x-4',
        )}
      />
    </span>
  )
}
