import { cn } from '@/lib/utils'

// The closed box every select-style control shares: the native select and the custom By trigger.
// Keep one definition so a trigger that opens a listbox looks exactly like the selects beside it.
export function selectControlClass(variant: 'default' | 'toolbar' = 'default', className?: string): string {
  return cn(
    'h-9 w-full min-w-0 appearance-none rounded-[8px] border-ws-line-control bg-ws-paper py-0 pr-8 pl-2.5 text-sm text-ws-ink outline-none transition-[border-color,box-shadow] duration-[120ms] focus-visible:border-ws-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ws-accent)_25%,transparent)] focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-ws-surface-2 disabled:text-ws-ink-3 touch:min-h-11 touch:text-base',
    variant === 'toolbar' ? 'border' : 'border-[1.5px]',
    className,
  )
}
