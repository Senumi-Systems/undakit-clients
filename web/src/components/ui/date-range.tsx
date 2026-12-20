import { useId, useState } from 'react'
import { DatePicker } from './date-picker'
import { Field } from './field'
import { SegmentedControl } from './segmented'
import { Checkbox } from './checkbox'
import { customRangeError, granularityFor, presetDays, type DateRange, type RangePreset } from './date-range-model'

const PRESETS: { value: RangePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'month', label: 'This month' },
  { value: 'custom', label: 'Custom' },
]

export interface DateRangeControlProps {
  /** Starting range. The control keeps the person's choices and reports each valid one through onChange. */
  defaultRange: DateRange
  /** Starting preset. Defaults to Custom. */
  defaultPreset?: RangePreset
  /** Today as yyyy-MM-dd. The presets count back from it. */
  today: string
  onChange: (range: DateRange) => void
  /** Told when the custom dates are not usable (null when they are again). */
  onInvalid?: (message: string | null) => void
}

// Pick a period: a preset, or Custom with two dates, and whether to compare with the
// period before. Only a usable range is reported; a custom range that is not usable
// shows its message and waits for a fix.
export function DateRangeControl({ defaultRange, defaultPreset = 'custom', today, onChange, onInvalid }: DateRangeControlProps) {
  const base = useId()
  const [preset, setPreset] = useState<RangePreset>(defaultPreset)
  const [span, setSpan] = useState({ from: defaultRange.from, to: defaultRange.to })
  const [compare, setCompare] = useState(defaultRange.compare)
  const error = preset === 'custom' ? customRangeError(span.from, span.to) : null

  const report = (next: { from: string; to: string }, nextCompare: boolean) => {
    const problem = customRangeError(next.from, next.to)
    onInvalid?.(problem)
    if (problem) return
    onChange({ ...next, granularity: granularityFor(next.from, next.to), compare: nextCompare })
  }

  const choose = (next: RangePreset) => {
    setPreset(next)
    if (next === 'custom') return
    const days = presetDays(next, today)
    setSpan(days)
    report(days, compare)
  }

  const editFrom = (from: string) => {
    const next = { ...span, from }
    setSpan(next)
    report(next, compare)
  }

  const editTo = (to: string) => {
    const next = { ...span, to }
    setSpan(next)
    report(next, compare)
  }

  const toggleCompare = (next: boolean) => {
    setCompare(next)
    report(span, next)
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl label="Date range" options={PRESETS} value={preset} onChange={choose} itemClassName="whitespace-nowrap" />
        <Checkbox checked={compare} onChange={(event) => { toggleCompare(event.currentTarget.checked) }}>
          Compare with the period before
        </Checkbox>
      </div>
      {preset === 'custom' && (
        <div className="flex flex-wrap items-end gap-2.5">
          <Field id={`${base}-from`} label="From">
            <DatePicker id={`${base}-from`} label="From" value={span.from} mode="date" presets={[]} onChange={editFrom} />
          </Field>
          <Field id={`${base}-to`} label="To" error={error ?? undefined}>
            <DatePicker id={`${base}-to`} label="To" value={span.to} mode="date" presets={[]} onChange={editTo} />
          </Field>
        </div>
      )}
    </div>
  )
}
