import { useId } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { Field } from '@/components/ui/field'
import { Cluster, Inline, Stack } from '@/components/ui/stack'
import type { RangeError } from '@/components/ui/date-range-model'
import { SelectField } from '@/components/ui/select-field'
import type { RangeChoice } from './insights-model'

const CHOICES: { value: RangeChoice; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'last_7_days', label: 'Last 7 days' },
  { value: 'last_30_days', label: 'Last 30 days' },
  { value: 'last_3_months', label: 'Last 3 months' },
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'custom', label: 'Custom' },
]

export interface InsightsRangeProps {
  choice: RangeChoice
  /** The dates the person typed for a custom range; kept even when they are not usable yet. */
  draft: { from: string; to: string }
  error: RangeError | null
  compare: boolean
  onChoose: (choice: RangeChoice) => void
  onDraft: (dates: { from: string; to: string }) => void
  onCompare: (compare: boolean) => void
}

// The period picker and the compare toggle. On phone the row is Range (the box takes the width) beside Compare, with
// Range named by aria-label rather than a label above it. From tablet up a visible "Range" sits before the box.
// Custom shows two dates under the row.
export function InsightsRange({ choice, draft, error, compare, onChoose, onDraft, onCompare }: Readonly<InsightsRangeProps>) {
  const id = useId()
  return (
    <Stack className="w-full min-w-0 gap-2.5 tablet:w-auto">
      <Cluster className="flex-nowrap items-center gap-2">
        <Inline aria-hidden="true" className="hidden shrink-0 text-sm text-ws-ink-2 tablet:inline">Range</Inline>
        <SelectField id={`${id}-range`} aria-label="Range" value={choice} options={CHOICES} wrapperClassName="min-w-0 flex-1 tablet:flex-none" className="w-full tablet:w-auto" onChange={(event) => { onChoose(event.target.value as RangeChoice) }} />
        {/* The Compare box is field height, so it sits level with the Range box on phone. */}
        <Checkbox checked={compare} onChange={(event) => { onCompare(event.currentTarget.checked) }} className="shrink-0 h-9 touch:h-11 rounded-[8px] border border-ws-line-control px-3 max-tablet:border-[1.5px] tablet:h-auto tablet:rounded-none tablet:border-0 tablet:px-0">
          <Stack className="max-tablet:hidden">Compare with the period before</Stack>
          <Stack className="tablet:hidden">Compare</Stack>
        </Checkbox>
      </Cluster>
      {choice === 'custom' && (
        <Cluster className="flex-wrap items-end gap-2.5">
          <Field id={`${id}-from`} label="From">
            <DatePicker id={`${id}-from`} label="From" value={draft.from} mode="date" presets={[]} onChange={(from) => { onDraft({ ...draft, from }) }} />
          </Field>
          <Field id={`${id}-to`} label="To" error={error ?? undefined}>
            <DatePicker id={`${id}-to`} label="To" value={draft.to} mode="date" presets={[]} onChange={(to) => { onDraft({ ...draft, to }) }} />
          </Field>
        </Cluster>
      )}
    </Stack>
  )
}
