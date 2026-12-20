import type { InputHTMLAttributes, ReactNode } from 'react'
import { DesignIcon } from './design-icon'
import { cn } from '@/lib/utils'

// The one checkbox. A visually hidden native input keeps Space toggling, form
// submission and screen-reader state; the drawn box follows its :checked and
// :indeterminate state through peer variants. `size="md"` is the 20px box used
// in list tables; the default is the 18px box from WS-Components. Children are
// the label, set after the box in text-sm; without them the box alone is labelled
// by aria-label.
const boxSize = { default: 'size-[18px]', md: 'size-5' } as const

export function Checkbox({ className, indeterminate = false, disabled, size = 'default', children, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & { indeterminate?: boolean; size?: keyof typeof boxSize; children?: ReactNode }) {
  return (
    <label className={cn(children ? 'inline-flex cursor-pointer items-center gap-2.5 text-sm text-ws-ink has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50' : 'inline-grid shrink-0 cursor-pointer place-items-center has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50', className)}>
      <input
        type="checkbox"
        className="peer sr-only"
        disabled={disabled}
        ref={(element) => { if (element) element.indeterminate = indeterminate }}
        {...props}
      />
      <span
        aria-hidden="true"
        className={cn('relative grid shrink-0 place-items-center rounded-[4px] border-[1.5px] border-ws-line-control bg-ws-paper text-xs text-ws-paper transition-colors touch:after:absolute touch:after:-inset-[13px] touch:after:content-[\'\'] peer-checked:border-ws-accent peer-checked:bg-ws-accent peer-indeterminate:border-ws-accent peer-indeterminate:bg-ws-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ws-accent [&_svg]:hidden peer-checked:[&_.ws-tick-check]:block peer-indeterminate:[&_.ws-tick-check]:hidden peer-indeterminate:[&_.ws-tick-minus]:block', boxSize[size])}
      >
        {/* The icons are descendants of the box, not siblings of the input, so the peer state is applied to them from the box. */}
        <DesignIcon name="check" size={12} className="ws-tick-check" />
        <DesignIcon name="minus" size={12} className="ws-tick-minus" />
      </span>
      {children && <span className="min-w-0">{children}</span>}
    </label>
  )
}
