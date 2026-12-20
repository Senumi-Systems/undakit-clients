import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { DesignIcon } from '@/components/ui/design-icon'
import { Label } from '@/components/ui/label'
import { Popover } from '@/components/ui/popover'
import { SelectField } from '@/components/ui/select-field'
import { selectControlClass } from '@/components/ui/select-control'
import { Cluster, Inline, Stack } from '@/components/ui/stack'
import { queryExplore, type ExploreDimension, type ExploreRecordType } from '@/lib/api/explore'
import { cn } from '@/lib/utils'
import {
  addFilter, byText, chooseBy, chooseGrain, chooseRecord, filterableFields, groupedDimensions, GROUP_CHOICES, orderedMeasures, removeFilter, splittableDimensions, topOf, type FilterRule, type Grain, type Question,
} from './explore-model'

export interface ExploreBuilderProps {
  records: readonly ExploreRecordType[]
  record: ExploreRecordType | undefined
  question: Question
  onChange: (next: Question) => void
}

/** The question's fields: Records, Measure, By, Over time, Filters and Groups. Desktop puts them in a column; smaller screens wrap them above the result. */
export function ExploreBuilder({ records, record, question, onChange }: Readonly<ExploreBuilderProps>) {
  const id = useId()
  const recordOptions = [{ value: '', label: 'Pick a record type' }, ...records.map((item) => ({ value: item.record_type, label: item.label }))]
  const measureOptions = record ? orderedMeasures(record.measures).map((measure) => ({ value: measure.key, label: measure.label })) : []
  return (
    <Cluster className="w-full flex-wrap items-start gap-x-3 gap-y-3 desk:flex-col desk:items-stretch desk:gap-4">
      <BuilderField id={`${id}-records`} label="Records">
        <SelectField id={`${id}-records`} wrapperClassName="w-full" className="w-full" value={question.recordType} options={recordOptions} onChange={(event) => {
          const next = records.find((item) => item.record_type === event.target.value)
          if (next) onChange(chooseRecord(question, next))
        }} />
      </BuilderField>
      {record && (
        <>
          <BuilderField id={`${id}-measure`} label="Measure">
            <SelectField id={`${id}-measure`} wrapperClassName="w-full" className="w-full" value={question.measure} options={measureOptions} onChange={(event) => { onChange({ ...question, measure: event.target.value }) }} />
          </BuilderField>
          <ByField id={`${id}-by`} record={record} question={question} onChange={onChange} />
          <BuilderField id={`${id}-time`} label="Over time">
            <SelectField id={`${id}-time`} wrapperClassName="w-full" className="w-full" value={question.grain} options={timeOptions(question.by !== '')} onChange={(event) => { onChange(chooseGrain(question, grainOf(event.target.value))) }} />
          </BuilderField>
          <FiltersField id={`${id}-filters`} record={record} question={question} onChange={onChange} />
          <BuilderField id={`${id}-groups`} label="Groups">
            <SelectField id={`${id}-groups`} wrapperClassName="w-full" className="w-full" value={String(question.top)} options={GROUP_CHOICES.map((choice) => ({ value: String(choice.value), label: choice.label }))} onChange={(event) => {
              onChange({ ...question, top: topOf(event.target.value) })
            }} />
          </BuilderField>
        </>
      )}
    </Cluster>
  )
}

// A label above a field, the way the builder reads: a plain word, then the control.
function BuilderField({ id, label, children }: Readonly<{ id: string; label: string; children: ReactNode }>) {
  return (
    <Stack className="min-w-[180px] flex-1 gap-1.5 desk:min-w-0 desk:flex-none">
      <Label htmlFor={id} className="text-xs font-semibold text-ws-ink-2">{label}</Label>
      {children}
    </Stack>
  )
}

// By opens a listbox of the record's own fields and the fields of each link, grouped. Only one split at a time.
function ByField({ id, record, question, onChange }: Readonly<{ id: string; record: ExploreRecordType; question: Question; onChange: (next: Question) => void }>) {
  const listId = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const close = () => {
    setOpen(false)
    triggerRef.current?.focus()
  }
  const pick = (path: string) => {
    close()
    onChange(chooseBy(question, path))
  }
  const text = byText(record, question.by)
  return (
    <Stack className="min-w-[180px] flex-1 gap-1.5 desk:min-w-0 desk:flex-none">
      <Label htmlFor={id} className="text-xs font-semibold text-ws-ink-2">By</Label>
      <Popover
        open={open}
        onOpenChange={(next) => { if (next) setOpen(true); else close() }}
        label="By"
        title={null}
        width={280}
        sheet
        trigger={
          <span className="relative flex w-full min-w-0">
            <button ref={triggerRef} id={id} data-explore-by type="button" aria-haspopup="listbox" aria-label={`By: ${text}`} onClick={() => { setOpen(!open) }} className={selectControlClass('default', 'pr-9 text-left')}>
              <span className="block truncate">{text}</span>
            </button>
            <DesignIcon name="chevronDown" size={16} className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-ws-ink-3" />
          </span>
        }
      >
        <ByList listId={listId} record={record} measure={question.measure} selected={question.by} onPick={pick} />
      </Popover>
    </Stack>
  )
}

// The option an arrow, Home or End key moves to, clamped to the list; null for any other key.
function moveTarget(key: string, at: number, count: number): number | null {
  if (count === 0) return null
  const moves: Partial<Record<string, number>> = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: count - 1 }
  const target = moves[key]
  return target === undefined ? null : Math.min(count - 1, Math.max(0, target))
}

// The grouped options. Arrow keys move through every option across groups; Home and End jump to the ends.
function ByList({ listId, record, measure, selected, onPick }: Readonly<{ listId: string; record: ExploreRecordType; measure: string; selected: string; onPick: (path: string) => void }>) {
  const groups = groupedDimensions(splittableDimensions(record, measure))
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'))
    const at = options.indexOf(document.activeElement as HTMLButtonElement)
    const target = moveTarget(event.key, at, options.length)
    if (target === null) return
    event.preventDefault()
    options[target]?.focus()
  }
  return (
    <Stack id={listId} role="listbox" aria-label="By" onKeyDown={onKeyDown} className="max-h-[360px] gap-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <Stack role="group" aria-label="No split" className="gap-0.5">
        <GroupLabel>No split</GroupLabel>
        <ByOption path="" label="Nothing, one total" current={selected === ''} onPick={onPick} />
      </Stack>
      {groups.map((group) => (
        <Stack key={group.name || 'own'} role="group" aria-label={group.name || record.label} className="gap-0.5">
          <GroupLabel>{group.name || record.label}</GroupLabel>
          {group.dimensions.map((dimension) => (
            <ByOption key={dimension.path} path={dimension.path} label={dimension.label} hint={hintOf(dimension)} current={selected === dimension.path} onPick={onPick} />
          ))}
        </Stack>
      ))}
    </Stack>
  )
}

function hintOf(dimension: ExploreDimension): string | undefined {
  if (dimension.hops === 0) return undefined
  return dimension.hops === 1 ? '1 link away' : `${String(dimension.hops)} links away`
}

function GroupLabel({ children }: Readonly<{ children: ReactNode }>) {
  return <Inline className="px-2 pt-2 text-xs font-semibold text-ws-ink-3">{children}</Inline>
}

function ByOption({ path, label, hint, current, onPick }: Readonly<{ path: string; label: string; hint?: string; current: boolean; onPick: (path: string) => void }>) {
  return (
    <Button type="button" variant="quiet" role="option" aria-selected={current} onClick={() => { onPick(path) }} className={cn('h-10 w-full justify-between px-2 text-sm font-normal', current && 'bg-ws-sel')}>
      <Inline>{label}</Inline>
      {hint && <Inline className="text-[11px] text-ws-ink-3">{hint}</Inline>}
    </Button>
  )
}

// Filter chips, then Add filter. The add row takes a field and a value that appears in the range, then Add.
function FiltersField({ id, record, question, onChange }: Readonly<{ id: string; record: ExploreRecordType; question: Question; onChange: (next: Question) => void }>) {
  const [adding, setAdding] = useState(false)
  return (
    <Stack className="min-w-[180px] flex-1 gap-2 desk:min-w-0 desk:flex-none">
      <Label htmlFor={`${id}-add`} className="text-xs font-semibold text-ws-ink-2">Filters</Label>
      <Cluster className="flex-wrap gap-2">
        {question.filters.map((rule) => <FilterChip key={rule.field} rule={rule} onRemove={() => { onChange(removeFilter(question, rule.field)) }} />)}
        <Button id={`${id}-add`} type="button" variant="quiet" aria-expanded={adding} onClick={() => { setAdding(!adding) }} className="h-8 gap-1.5 px-2 text-[13px] font-semibold">
          <DesignIcon name="plus" size={14} />
          Add filter
        </Button>
      </Cluster>
      {adding && (
        <AddFilterRow record={record} question={question} onAdded={(rule) => { setAdding(false); onChange(addFilter(question, rule)) }} />
      )}
    </Stack>
  )
}

function FilterChip({ rule, onRemove }: Readonly<{ rule: FilterRule; onRemove: () => void }>) {
  const text = `${rule.fieldLabel} is ${rule.label}`
  return (
    <Cluster className="inline-flex h-8 items-center gap-1 rounded-full border border-ws-line-2 bg-ws-surface-2 pr-1 pl-3 text-[13px] font-semibold text-ws-ink">
      <Inline>{text}</Inline>
      <Button type="button" variant="quiet" aria-label={`Remove filter ${text}`} onClick={onRemove} className="size-[26px] rounded-full p-0">
        <DesignIcon name="close" size={12} />
      </Button>
    </Cluster>
  )
}

// The add row: the field, the value (the values this range holds for it), then Add.
function AddFilterRow({ record, question, onAdded }: Readonly<{ record: ExploreRecordType; question: Question; onAdded: (rule: FilterRule) => void }>) {
  const id = useId()
  const [field, setField] = useState('')
  const [value, setValue] = useState('')
  const fields = filterableFields(record)
  const dimension = fields.find((item) => item.path === field)
  const values = useValuesOf(record, field, question)
  const chosen = values.find((item) => item.value === value)
  return (
    <Stack className="gap-2 rounded-ws-card bg-ws-surface-2 p-2.5">
      <Cluster className="flex-wrap items-end gap-2">
        <SelectField id={`${id}-field`} aria-label="Field" value={field} options={[{ value: '', label: 'Pick a field' }, ...fields.map((item) => ({ value: item.path, label: item.label }))]} onChange={(event) => { setField(event.target.value); setValue('') }} />
        <SelectField id={`${id}-value`} aria-label="Value" value={value} disabled={field === ''} options={[{ value: '', label: 'Pick a value' }, ...values.map((item) => ({ value: item.value, label: item.label }))]} onChange={(event) => { setValue(event.target.value) }} />
        <Button type="button" variant="default" disabled={!dimension || !chosen} onClick={() => { if (dimension && chosen) onAdded({ field: dimension.path, value: chosen.value, label: chosen.label, fieldLabel: dimension.label }) }}>Add</Button>
      </Cluster>
    </Stack>
  )
}

interface ValueOption {
  value: string
  label: string
}

// The values a field holds in the question's range: one count per value, read the same way as the result.
function useValuesOf(record: ExploreRecordType, field: string, question: Question): ValueOption[] {
  const query = useQuery({
    queryKey: ['explore', 'values', record.record_type, field, question.from, question.to],
    enabled: field !== '',
    queryFn: ({ signal }) => queryExplore({ metrics: [], measures: [{ record_type: record.record_type, agg: 'count' }], dimensions: [field], from: question.from, to: question.to, grain: 'range' }, signal),
    staleTime: 30_000,
    retry: false,
  })
  if (!query.data) return []
  return query.data.result.rows.flatMap((row) => {
    const value = row.group[0]
    return value ? [{ value, label: labelOf(row.labels?.[0], value) }] : []
  })
}

// The record's title when the Engine gave one, else the stored value.
function labelOf(title: string | undefined, value: string): string {
  return title === undefined || title === '' ? value : title
}

// The Over time choices. A split has no time, so the time grains are off while one is set.
function timeOptions(split: boolean): { value: Grain; label: string; disabled?: boolean }[] {
  return [
    { value: 'range', label: 'One value for the range' },
    { value: 'day', label: 'By day', disabled: split },
    { value: 'week', label: 'By week (Monday start)', disabled: split },
    { value: 'month', label: 'By month', disabled: split },
  ]
}

function grainOf(value: string): Grain {
  return value === 'day' || value === 'week' || value === 'month' ? value : 'range'
}
