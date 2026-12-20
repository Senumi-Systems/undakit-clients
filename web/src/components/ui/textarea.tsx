import type { KeyboardEvent, Ref, TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'
import { useFieldContext } from './field-context'

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  ref?: Ref<HTMLTextAreaElement>
  /** Ctrl+Enter (or ⌘+Enter) calls this. Use it where a Save button sits next to the box. */
  onSubmit?: () => void
}

// The one multi-line text box. Same box as the Text input: 1.5 px form border,
// 8 px radius, 84 px minimum height, vertical resize only. A field inside <Field>
// takes its id, aria-describedby and aria-invalid from the Field.
export function Textarea({ className, onSubmit, onKeyDown, ref, ...props }: TextareaProps) {
  const field = useFieldContext()
  const describedBy = [props['aria-describedby'], field?.describedBy].filter(Boolean).join(' ') || undefined
  const invalid = Boolean(field?.invalid) || props['aria-invalid'] === true || props['aria-invalid'] === 'true'

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (onSubmit && event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
      event.preventDefault()
      onSubmit()
    }
    onKeyDown?.(event)
  }

  return (
    <textarea
      {...props}
      ref={ref}
      id={props.id ?? field?.id}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onKeyDown={handleKeyDown}
      className={cn(
        'flex w-full min-w-0 min-h-[84px] resize-y rounded-[8px] border-[1.5px] border-ws-line-control bg-ws-paper px-2.5 py-2.5 text-sm text-ws-ink outline-none transition-[border-color,box-shadow] duration-[120ms] placeholder:text-ws-ink-3 focus-visible:border-ws-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ws-accent)_25%,transparent)] focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-ws-surface-2 disabled:text-ws-ink-3 touch:text-base',
        invalid && 'border-ws-red',
        className,
      )}
    />
  )
}
