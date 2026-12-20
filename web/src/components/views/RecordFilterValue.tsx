import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Chip } from '@/components/ui/chip'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { DatePicker } from '@/components/ui/date-picker'
import { Input } from '@/components/ui/input'
import { fetchList } from '@/lib/api/resources'
import { linkPickerSearchParams } from '@/components/forms/link-search'
import { filterValuePlaceholder, type FilterRule } from '@/lib/list-filters'
import type { Field } from '@/types/undakit'

// The value control of one filter rule, by its kind and condition: choice chips, a record
// picker for a link, a day picker for "before", and a typed box for text, amounts and days.

interface RuleValueProps {
  id: string
  rule: FilterRule
  field: Field | undefined
  currency: string
  invalid: boolean
  onChange: (patch: Partial<FilterRule>) => void
}

function choicesOf(field: Field | undefined): string[] {
  return (field?.options ?? '').split('\n').map((option) => option.trim()).filter(Boolean)
}

function ChoiceValue({ field, picked, onChange }: { field: Field | undefined; picked: string[]; onChange: (value: string[]) => void }) {
  return (
    <span className="flex flex-wrap gap-1">
      {choicesOf(field).map((choice) => {
        const on = picked.includes(choice)
        return (
          <Chip key={choice} pressed={on} onClick={() => onChange(on ? picked.filter((value) => value !== choice) : [...picked, choice])}>
            {choice}
          </Chip>
        )
      })}
    </span>
  )
}

// A record picker: the rows come from the linked DocType, searched by name as the person types.
function LinkValue({ id, target, label, value, invalid, onChange }: { id: string; target: string; label: string; value: string; invalid: boolean; onChange: (value: string) => void }) {
  const [query, setQuery] = useState('')
  const term = query.trim()
  const rows = useQuery({
    queryKey: ['record-filter-link', target, term],
    queryFn: async () => (await fetchList(target, linkPickerSearchParams(term, ['name']))).data ?? [],
    enabled: Boolean(target),
    staleTime: 30_000,
  })
  const options: ComboboxOption[] = (rows.data ?? []).map((row) => ({ value: String(row.name), label: String(row.name) }))
  return (
    <Combobox
      id={id}
      label={label}
      options={options}
      displayValue={value}
      query={query}
      onQueryChange={setQuery}
      onSelect={(option) => { onChange(option.value); setQuery('') }}
      onClear={() => onChange('')}
      placeholder="Type to search"
      invalid={invalid}
    />
  )
}

export function RuleValue({ id, rule, field, currency, invalid, onChange }: RuleValueProps) {
  const text = typeof rule.value === 'string' ? rule.value : ''
  if (rule.op === 'empty') return <span className="pt-[9px] text-[13px] text-ws-ink-3">No value needed</span>
  if (rule.kind === 'choice') return <ChoiceValue field={field} picked={Array.isArray(rule.value) ? rule.value : []} onChange={(value) => onChange({ value })} />
  if (rule.kind === 'link') return <LinkValue id={id} target={field?.options ?? ''} label={field?.label ?? 'Value'} value={text} invalid={invalid} onChange={(value) => onChange({ value })} />
  if (rule.kind === 'date' && rule.op !== 'within') {
    return <DatePicker id={id} label="Value" mode={field?.fieldtype === 'Datetime' ? 'datetime' : 'date'} value={text} onChange={(value) => onChange({ value })} />
  }
  return (
    <Input
      id={id}
      aria-label="Value"
      variant="toolbar"
      aria-invalid={invalid ? true : undefined}
      value={text}
      inputMode={rule.kind === 'num' || rule.op === 'within' ? 'numeric' : 'text'}
      placeholder={filterValuePlaceholder(rule, currency)}
      onChange={(event) => onChange({ value: event.target.value })}
    />
  )
}
