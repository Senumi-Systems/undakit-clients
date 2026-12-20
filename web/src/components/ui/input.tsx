import { useRef, type InputHTMLAttributes, type Ref } from 'react'
import { cn } from '@/lib/utils'
import { DesignIcon } from './design-icon'
import { useFieldContext } from './field-context'

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  ref?: Ref<HTMLInputElement>
  /** 36 px by default, 32 px in dense toolbars. Phones are 44 px whatever the size. */
  size?: 'default' | 'sm'
  /** Table cell: fills the row, accent border, no separate box. */
  inline?: boolean
  /** Search: leading magnifier and a clear button while there is a value. `type="search"` does the same. */
  search?: boolean
  /** Search: runs after the clear button empties the field. onChange always runs. */
  onClear?: () => void
  /** Search: classes for the input itself; `className` then styles the wrapper. */
  inputClassName?: string
  /** Toolbar and filter rows use the 1 px border; form fields keep 1.5 px. Search is always toolbar. */
  variant?: 'default' | 'toolbar'
}

// Empties a controlled input the way typing would: the native setter plus an
// input event, so React's onChange runs with an event whose value is ''.
function emptyNativeInput(element: HTMLInputElement) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setValue?.call(element, '')
  element.dispatchEvent(new Event('input', { bubbles: true }))
}

// The one text input. Numbers get the decimal keypad by default; a field
// inside <Field> takes its id, aria-describedby and aria-invalid from the Field.
export function Input({ className, inputClassName, type = 'text', size = 'default', inline = false, search = false, onClear, variant = 'default', ref, ...props }: InputProps) {
  const field = useFieldContext()
  const nativeRef = useRef<HTMLInputElement | null>(null)
  const isSearch = search || type === 'search'
  const thinBorder = isSearch || variant === 'toolbar'
  const invalid = Boolean(field?.invalid) || props['aria-invalid'] === true || props['aria-invalid'] === 'true'
  const describedBy = [props['aria-describedby'], field?.describedBy].filter(Boolean).join(' ') || undefined
  const showClear = isSearch && String(props.value ?? '') !== ''

  const clear = () => {
    const element = nativeRef.current
    if (element) {
      emptyNativeInput(element)
      element.focus()
    }
    onClear?.()
  }

  const control = (
    <input
      {...props}
      ref={(element) => {
        nativeRef.current = element
        if (typeof ref === 'function') ref(element)
        else if (ref) (ref as { current: HTMLInputElement | null }).current = element
      }}
      id={props.id ?? field?.id}
      type={isSearch ? 'search' : type}
      inputMode={props.inputMode ?? (type === 'number' ? 'decimal' : undefined)}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className={cn(
        'flex w-full min-w-0 rounded-[8px] border-ws-line-control bg-ws-paper px-2.5 text-sm text-ws-ink outline-none transition-[border-color,box-shadow] duration-[120ms] placeholder:text-ws-ink-3 focus-visible:border-ws-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ws-accent)_25%,transparent)] focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-ws-surface-2 disabled:text-ws-ink-3',
        inline
          ? 'h-[calc(var(--ws-row-h)-8px)] rounded-md border-2 border-ws-accent px-2'
          : cn(size === 'sm' ? 'h-8' : 'h-9', thinBorder ? 'border' : 'border-[1.5px]'),
        !inline && 'touch:min-h-11 touch:text-base',
        invalid && 'border-ws-red',
        isSearch && 'pl-[34px] [&::-webkit-search-cancel-button]:appearance-none',
        isSearch && showClear && 'pr-9',
        !isSearch && className,
        inputClassName,
      )}
    />
  )

  if (!isSearch) return control
  return (
    <div className={cn('relative w-full', className)}>
      <DesignIcon name="search" size={16} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ws-ink-3" />
      {control}
      {showClear && (
        <button
          type="button"
          aria-label="Clear"
          onClick={clear}
          className="absolute top-1/2 right-1 grid size-6 -translate-y-1/2 place-items-center rounded-md text-ws-ink-3 transition-colors duration-[120ms] hover:bg-ws-surface-2 hover:text-ws-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ws-ink"
        >
          <DesignIcon name="close" size={14} />
        </button>
      )}
    </div>
  )
}
