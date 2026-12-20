import { useState, type ComponentProps } from 'react'
import { Input } from '@/components/views/StudioPrimitives'
import {
  decimalValue,
  formatDecimalText,
  nextDecimalText,
  pastedDecimalText,
} from '@/lib/decimal-input'

interface DecimalInputProps
  extends Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'type' | 'inputMode'> {
  /** Stored value: an exact decimal string (numbers from older records are accepted). */
  value: unknown
  /** Fraction digits allowed while typing and shown after blur. Undefined means no limit. */
  precision?: number
  /** Blurred display pads to at least this many fraction digits. */
  minFraction?: number
  allowNegative?: boolean
  /** Receives an exact decimal string, or null when the box is empty or incomplete. */
  onValueChange: (value: string | null) => void
}

/**
 * Decimal text box that keeps exactly what the user types while focused and formats for display
 * only on blur. Re-formatting the stored value on every keystroke (the old behaviour) turned the
 * typed "180" into "1.01".
 */
export function DecimalInput({
  value,
  precision,
  minFraction = 0,
  allowNegative = true,
  onValueChange,
  onFocus,
  onBlur,
  onPaste,
  ...rest
}: DecimalInputProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const opts = { precision, allowNegative }
  const formatted = formatDecimalText(value, precision, minFraction)
  const shown = draft ?? formatted
  const commit = (text: string) => {
    setDraft(text)
    onValueChange(decimalValue(text))
  }
  return (
    <Input
      {...rest}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={shown}
      onFocus={(event) => {
        setDraft(formatted)
        event.currentTarget.select()
        onFocus?.(event)
      }}
      onChange={(event) => commit(nextDecimalText(shown, event.target.value, opts))}
      onPaste={(event) => {
        onPaste?.(event)
        event.preventDefault()
        const pasted = pastedDecimalText(event.clipboardData.getData('text'))
        if (pasted == null) return
        const next = nextDecimalText('', pasted, opts)
        if (next !== '' || pasted === '') commit(next)
      }}
      onBlur={(event) => {
        setDraft(null)
        onBlur?.(event)
      }}
    />
  )
}
