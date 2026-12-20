import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { FieldContext } from './field-context'
import { fieldLabelClass } from './field-label'

export type FieldMark = 'required' | 'optional' | 'none'

export interface FieldProps {
  /** Id of the control inside; the label points at it and the hint and error are linked to it. */
  id: string
  label: ReactNode
  /** Marks the field in words after the label. The form decides which of the two it marks. */
  mark?: FieldMark
  hint?: ReactNode
  error?: ReactNode
  /** Optional character counter on the hint line; turns red over the limit. */
  counter?: { value: number; max: number }
  /** Grid cells: the column header names the control, so the label is read by screen readers only. */
  labelHidden?: boolean
  className?: string
  children: ReactNode
}

// The one wrapper for form controls: label above, control, then the error and
// the permanent hint. Controls read the id, aria-describedby and
// aria-invalid from FieldContext, so a caller only passes the text.
export function Field({ id, label, mark = 'none', hint, error, counter, labelHidden = false, className, children }: FieldProps) {
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined
  const over = counter ? counter.value > counter.max : false
  // Near the limit (90 %) the counter turns amber and is announced; over it, red.
  const near = counter ? counter.value >= counter.max * 0.9 : false
  return (
    <FieldContext.Provider value={{ id, describedBy, invalid: Boolean(error) }}>
      <div data-slot="field" className={cn('flex min-w-0 flex-col gap-1', className)}>
        <label id={`${id}-label`} htmlFor={id} className={cn(fieldLabelClass, labelHidden && 'sr-only')}>
          {label}
          {mark !== 'none' && <span className="font-normal text-ws-ink-3">{labelHidden ? `, ${mark}` : ` (${mark})`}</span>}
        </label>
        {children}
        {error && <p id={errorId} role="alert" className="text-xs font-semibold text-ws-red">{error}</p>}
        {(hint || counter) && (
          <div className="flex items-baseline justify-between gap-3 text-xs text-ws-ink-3">
            <span id={hintId}>{hint}</span>
            {counter && (
              <span aria-live={near ? 'polite' : undefined} className={cn('tabular-nums', near && 'text-ws-warning-ink', over && 'font-semibold text-ws-red')}>
                {`${counter.value} / ${counter.max}`}
              </span>
            )}
          </div>
        )}
      </div>
    </FieldContext.Provider>
  )
}
