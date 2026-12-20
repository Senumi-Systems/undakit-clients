import { useId, useState, type ClipboardEvent, type FocusEvent, type KeyboardEvent, type Ref } from 'react'
import { decimalValue, nextDecimalText, pastedDecimalText } from '@/lib/decimal-input'
import { cn } from '@/lib/utils'
import { useFieldContext } from './field-context'
import { MONEY_ERROR, PHONE_ERROR, PHONE_PREFIX, formatMoneyText, formatPhoneText, normalisePhone } from './money-format'

export interface MoneyInputProps {
  id?: string
  /** money: amounts in the currency prefix. phone: Kenyan mobile numbers, stored as +254… */
  kind?: 'money' | 'phone'
  /** Stored value: an exact decimal string for money, +254… for phone. */
  value: unknown
  /** Receives the stored form: a decimal string or +254 number; null while empty or incomplete. */
  onValueChange: (value: string | null) => void
  /** Money: the currency code in front, from the field or site currency. */
  currency?: string
  /** Money: fraction digits, 0 or 2. Formatting on leave pads to this many. */
  precision?: number
  allowNegative?: boolean
  disabled?: boolean
  className?: string
  /** Table cells: the box fills a grid cell with the accent edit border and no focus ring of its own. */
  cell?: boolean
  /** Money only. 'inside' draws the currency inside the field, at its left edge, as the till board does; the default is a separate cell. */
  prefixPlacement?: 'cell' | 'inside'
  /** Editing a grid cell or an entry row: the input takes focus when it appears. */
  autoFocus?: boolean
  inputRef?: Ref<HTMLInputElement>
  'aria-label'?: string
  'aria-required'?: boolean
  /** Runs only when the amount is valid on leave; an invalid amount keeps focus out and shows the error. */
  onBlur?: (event: FocusEvent<HTMLInputElement>) => void
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  /** Runs first; a handler that calls preventDefault keeps the amount box from cleaning the paste. */
  onPaste?: (event: ClipboardEvent<HTMLInputElement>) => void
}

// The one box for money and Kenyan phone numbers. A prefix (currency or +254) sits
// in its own cell; the input keeps exactly what is typed while focused and formats
// only when the field is left, never while typing. Screen readers hear the prefix
// as part of the field's name.
export function MoneyInput({
  id, kind = 'money', value, onValueChange, currency = '', precision = 2, allowNegative = false, disabled = false, className,
  cell = false, prefixPlacement = 'cell', autoFocus, inputRef, 'aria-label': ariaLabel, 'aria-required': ariaRequired, onBlur: onBlurProp, onKeyDown, onPaste: onPasteProp,
}: MoneyInputProps) {
  const field = useFieldContext()
  const generated = useId()
  const prefixId = `${generated}-prefix`
  const errorId = `${generated}-error`
  const phone = kind === 'phone'
  const prefix = phone ? PHONE_PREFIX : currency
  const inside = !phone && prefixPlacement === 'inside' && Boolean(prefix) && !cell
  const [draft, setDraft] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const shown = draft ?? (phone ? formatPhoneText(value) : formatMoneyText(value, precision))
  const invalid = Boolean(field?.invalid) || failed
  const describedBy = [prefix ? prefixId : null, field?.describedBy, failed ? errorId : null].filter(Boolean).join(' ') || undefined

  const onFocus = () => {
    setFailed(false)
    const raw = String(value ?? '').trim()
    setDraft(phone ? raw.replace(PHONE_PREFIX, '') : raw)
  }

  const onChange = (typed: string) => {
    setFailed(false)
    if (phone) {
      const text = typed.replace(/[^\d\s+-]/g, '')
      setDraft(text)
      onValueChange(text.trim() === '' ? null : text.trim())
      return
    }
    const next = nextDecimalText(shown, typed, { precision, allowNegative })
    setDraft(next)
    onValueChange(decimalValue(next))
  }

  // Formats the draft on leave. False when it is not an amount or number: the error shows and the value is not settled.
  const settle = (): boolean => {
    if (phone) {
      const text = (draft ?? '').trim()
      if (text === '') {
        setDraft(null)
        return true
      }
      const normal = normalisePhone(text)
      if (!normal) {
        setFailed(true)
        return false
      }
      setDraft(null)
      onValueChange(normal)
      return true
    }
    // A lone "-" or "." is not an amount: keep it and say so.
    if (draft != null && draft.trim() !== '' && decimalValue(draft) === null) {
      setFailed(true)
      return false
    }
    setDraft(null)
    return true
  }

  const onBlur = (event: FocusEvent<HTMLInputElement>) => {
    if (settle()) onBlurProp?.(event)
  }

  // Pasted amounts are cleaned the way typed ones are (commas, spaces, a decimal comma).
  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    onPasteProp?.(event)
    if (event.defaultPrevented || phone) return
    event.preventDefault()
    const pasted = pastedDecimalText(event.clipboardData.getData('text'))
    if (pasted == null) return
    const next = nextDecimalText('', pasted, { precision, allowNegative })
    if (next !== '' || pasted === '') {
      setDraft(next)
      onValueChange(decimalValue(next))
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div
        className={cn(
          'relative flex items-stretch overflow-hidden bg-ws-paper',
          cell
            ? 'h-[calc(var(--ws-row-h)-8px)] touch:h-12 rounded-md border-2 border-ws-accent'
            : 'rounded-lg border-[1.5px] transition-[border-color,box-shadow] duration-[120ms] focus-within:border-ws-accent focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ws-accent)_25%,transparent)] focus-within:outline-none',
          invalid ? 'border-ws-red' : !cell && 'border-ws-line-control',
          disabled && 'opacity-50',
          className,
        )}
      >
        {prefix && !inside && (
          <span id={prefixId} className="grid place-items-center border-r border-ws-line bg-ws-surface-2 px-2.5 text-[13px] font-semibold text-ws-ink-2">
            {prefix}
          </span>
        )}
        {prefix && inside && (
          <span id={prefixId} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-ws-ink-3">
            {prefix}
          </span>
        )}
        <input
          ref={inputRef}
          id={id ?? field?.id}
          type="text"
          autoFocus={autoFocus}
          aria-label={ariaLabel}
          aria-required={ariaRequired}
          inputMode={phone ? 'tel' : 'decimal'}
          autoComplete={phone ? 'tel-national' : 'off'}
          value={shown}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onFocus={onFocus}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          className={cn(
            'min-w-0 flex-1 border-0 bg-transparent px-2.5 text-sm text-ws-ink tabular-nums outline-none placeholder:text-ws-ink-3',
            cell ? 'h-full px-2' : 'min-h-9 touch:min-h-11 touch:text-base',
            !phone && 'text-right',
            inside && 'pl-[50px] text-[22px] font-bold touch:text-[22px]',
            disabled && 'cursor-not-allowed',
          )}
        />
      </div>
      {failed && (
        <p id={errorId} role="alert" className="text-xs font-semibold text-ws-red">
          {phone ? PHONE_ERROR : MONEY_ERROR}
        </p>
      )}
    </div>
  )
}
