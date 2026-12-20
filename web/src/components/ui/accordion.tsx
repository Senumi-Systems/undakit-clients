import { useState, type ReactNode, type SyntheticEvent } from 'react'
import { DesignIcon } from '@/components/ui/design-icon'
import { cn } from '@/lib/utils'

// A collapsible section on native <details> and <summary>, so Enter and Space toggle it and screen
// readers announce it without extra ARIA. Secondary detail stays closed until wanted. Pass
// `hasError` when the content holds a required field or an error: the section then opens itself and
// cannot be closed until the error clears, so errors are never hidden.

export interface AccordionProps {
  summary: ReactNode
  children: ReactNode
  /** Open on first render, for the item that answers the main question. */
  defaultOpen?: boolean
  /** Forces the section open while true; the user cannot collapse it. */
  hasError?: boolean
  className?: string
}

export function Accordion({ summary, children, defaultOpen = false, hasError = false, className }: AccordionProps) {
  const [userOpen, setUserOpen] = useState(defaultOpen)
  const open = userOpen || hasError
  const onToggle = (event: SyntheticEvent<HTMLDetailsElement>) => {
    // An error keeps the section open: put the native state back rather than let the user collapse it.
    if (hasError) event.currentTarget.open = true
    else setUserOpen(event.currentTarget.open)
  }

  return (
    <details
      className={cn('group border-b border-ws-line last:border-b-0', className)}
      open={open}
      onToggle={onToggle}
      data-error={hasError || undefined}
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 py-3 text-sm font-semibold text-ws-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ws-ink [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">{summary}</span>
        <DesignIcon name="chevronDown" size={16} className="shrink-0 text-ws-ink-3 transition-transform duration-200 ease-[cubic-bezier(.23,1,.32,1)] group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="pb-3">{children}</div>
    </details>
  )
}
