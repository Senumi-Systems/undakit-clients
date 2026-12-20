import { Popover } from '@/components/ui/popover'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { AppliedChip } from '@/components/ui/chip'
import { DesignIcon } from '@/components/ui/design-icon'
import { SegmentedControl } from '@/components/ui/segmented'
import { SelectField } from '@/components/ui/select-field'
import { formatDisplayNumber } from '@/lib/formatters'
import {
  activeFilterRules, filterOperators, filterRuleError, filterRuleIsValid, newFilterRule,
  NO_FILTERS, type FilterMatch, type FilterRule, type FilterState,
} from '@/lib/list-filters'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { useUIStore } from '@/lib/ui-store'
import type { Field } from '@/types/undakit'
import { useRecordCounts } from './record-counts'
import { recordNoun } from './record-type-label'
import { RuleValue } from './RecordFilterValue'

// The record list's filter builder: rule chips, the Filter chip and its popover.
// Rules live in ui-store per DocType, so they are remembered for the session.

interface RecordFilterBuilderProps {
  doctype: string
  /** The list's page title, for "Filter {title}". */
  title: string
  /** The visible list fields that can be filtered. */
  fields: Field[]
}

function valueText(rule: FilterRule, field: Field | undefined, currency: string, precision: number | null | undefined): string {
  if (rule.op === 'empty') return ''
  if (Array.isArray(rule.value)) return rule.value.join(' or ')
  if (rule.op === 'within') return `${rule.value.trim()} days`
  if (rule.kind !== 'num') return rule.value.trim()
  const amount = Number(rule.value.replace(/,/g, ''))
  return rule.money ? formatCurrency(amount, currency, resolvePrecision(field?.precision, precision)) : formatDisplayNumber(amount)
}

function chipText(rule: FilterRule, field: Field | undefined, currency: string, precision: number | null | undefined): string {
  const label = field?.label ?? rule.field
  const operator = filterOperators(rule.kind).find((option) => option.value === rule.op)?.label ?? ''
  const value = valueText(rule, field, currency, precision)
  return [label, operator, value].filter(Boolean).join(' ')
}

const MATCH_OPTIONS = [{ value: 'all', label: 'all' }, { value: 'any', label: 'any' }] as const

interface RuleRowProps {
  id: string
  rule: FilterRule
  lead: string
  fields: Field[]
  field: Field | undefined
  currency: string
  error: string
  onChange: (patch: Partial<FilterRule>) => void
  onChangeField: (fieldname: string) => void
  onRemove: () => void
}

// A wide panel: one row of columns. A narrow one (the phone sheet): a card, the field and condition side by side,
// the value full width. Keyed to the panel's width, so a phone in "Desktop site" mode gets the card too.
function FilterRuleRow({ id, rule, lead, fields, field, currency, error, onChange, onChangeField, onRemove }: RuleRowProps) {
  return (
    <div className="grid grid-cols-[48px_1fr_1fr_1.3fr_36px] items-start gap-1.5 @max-[560px]/filters:grid-cols-[1fr_1fr_44px] @max-[560px]/filters:gap-2 @max-[560px]/filters:rounded-xl @max-[560px]/filters:border @max-[560px]/filters:border-ws-line @max-[560px]/filters:bg-ws-surface @max-[560px]/filters:p-3">
      <span className="pt-[9px] text-right text-[13px] text-ws-ink-3 @max-[560px]/filters:col-start-1 @max-[560px]/filters:row-start-1 @max-[560px]/filters:pt-0 @max-[560px]/filters:text-left @max-[560px]/filters:font-semibold @max-[560px]/filters:text-ws-ink-2">{lead}</span>
      <div className="min-w-0 @max-[560px]/filters:col-start-1 @max-[560px]/filters:row-start-2">
        <SelectField aria-label="Field" variant="toolbar" value={rule.field} onChange={(event) => onChangeField(event.target.value)}>
          {fields.map((option) => <option key={option.fieldname} value={option.fieldname}>{option.label}</option>)}
        </SelectField>
      </div>
      <div className="min-w-0 @max-[560px]/filters:col-start-2 @max-[560px]/filters:row-start-2">
        <SelectField aria-label="Condition" variant="toolbar" value={rule.op} onChange={(event) => onChange({ op: event.target.value })}>
          {filterOperators(rule.kind).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </SelectField>
      </div>
      <div className="flex min-w-0 flex-col gap-1 @max-[560px]/filters:col-span-3 @max-[560px]/filters:col-start-1 @max-[560px]/filters:row-start-3">
        <RuleValue id={id} rule={rule} field={field} currency={currency} invalid={error !== ''} onChange={onChange} />
        {error && <span role="alert" className="text-xs font-semibold text-ws-red">{error}</span>}
      </div>
      <button type="button" onClick={onRemove} aria-label="Remove this filter" className="grid h-9 w-9 place-items-center rounded-lg text-ws-ink-3 @max-[560px]/filters:col-start-3 @max-[560px]/filters:row-start-1 @max-[560px]/filters:size-11 @max-[560px]/filters:h-11 @max-[560px]/filters:w-11">
        <DesignIcon name="close" size={16} />
      </button>
    </div>
  )
}

export function RecordFilterBuilder({ doctype, title, fields }: RecordFilterBuilderProps) {
  const state = useUIStore((store) => store.filterStates[doctype]) ?? NO_FILTERS
  const setFilterState = useUIStore((store) => store.setFilterState)
  const [open, setOpen] = useState(false)
  const active = activeFilterRules(state)
  const counts = useRecordCounts({ doctype, narrowed: active.length > 0, enabled: open })
  const [tried, setTried] = useState(false)
  const siteSettings = useSiteSettings()
  const currency = siteSettings.data?.currency || 'KES'
  const currencyPrecision = siteSettings.data?.currency_precision
  const fieldByName = useMemo(() => new Map(fields.map((field) => [field.fieldname, field])), [fields])
  const defaultField = fields.find((field) => field.fieldname === title) ?? fields[0]

  if (fields.length === 0) return null

  const commit = (next: FilterState) => setFilterState(doctype, next)
  const patchRule = (index: number, patch: Partial<FilterRule>) => commit({
    ...state,
    rules: state.rules.map((rule, position) => (position === index ? { ...rule, ...patch } : rule)),
  })
  const changeField = (index: number, fieldname: string) => {
    const field = fieldByName.get(fieldname)
    const next = field && newFilterRule(field)
    if (next) patchRule(index, next)
  }
  const removeRule = (index: number) => commit({ ...state, rules: state.rules.filter((_, position) => position !== index) })
  const addRule = () => {
    const rule = defaultField && newFilterRule(defaultField)
    if (rule) commit({ ...state, rules: [...state.rules, rule] })
  }
  const show = () => {
    setOpen(true)
    setTried(false)
    if (state.rules.length === 0) addRule()
  }
  // Closing drops rules that were left without a value, as the design does.
  const close = () => {
    setOpen(false)
    setTried(false)
    commit({ ...state, rules: state.rules.filter(filterRuleIsValid) })
  }
  const done = () => {
    if (state.rules.some((rule) => !filterRuleIsValid(rule))) {
      setTried(true)
      return
    }
    setOpen(false)
    setTried(false)
  }
  const clear = () => {
    setOpen(false)
    setTried(false)
    commit({ ...state, rules: [] })
  }
  const styled = open || active.length > 0
  const shownCount = counts.shown ?? counts.total
  const matchLine = counts.total === undefined ? '' : `${(shownCount ?? 0).toLocaleString('en-KE')} of ${counts.total.toLocaleString('en-KE')} ${recordNoun(doctype, counts.total)} match`
  const doneLabel = shownCount === undefined ? 'Done' : `Show ${shownCount.toLocaleString('en-KE')} ${recordNoun(doctype, shownCount)}`

  return (
    <div className="flex flex-wrap items-center gap-1 @max-[760px]/ws:contents">
      {state.rules.map((rule, index) => {
        if (!filterRuleIsValid(rule)) return null
        const text = chipText(rule, fieldByName.get(rule.field), currency, currencyPrecision)
        return (
          <AppliedChip key={index} className="@max-[760px]/ws:order-[-1]" text={text} onOpen={show} onRemove={() => removeRule(index)} />
        )
      })}
      <Popover
        open={open}
        onOpenChange={(next) => { if (!next) close() }}
        anchorClassName="@max-[760px]/ws:contents"
        label="Filters"
        title={null}
        width={640}
        sheet
        trigger={
          <button
            type="button"
            onClick={() => (open ? close() : show())}
            className={`inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[13px] font-semibold text-ws-ink-2 @max-[760px]/ws:order-[-2] @max-[760px]/ws:sticky @max-[760px]/ws:left-0 @max-[760px]/ws:z-[2] @max-[760px]/ws:h-11 @max-[760px]/ws:shadow-[6px_0_8px_-2px_var(--ws-paper)] ${styled ? 'border-solid border-ws-accent bg-ws-sel @max-[760px]/ws:bg-ws-sel' : 'border-dashed border-ws-line-control bg-transparent @max-[760px]/ws:border-ws-line-control @max-[760px]/ws:bg-ws-paper'}`}
          >
            <DesignIcon name="plus" size={14} />
            Filter
            {active.length > 0 && <span className="grid size-[18px] place-items-center rounded-full bg-ws-ink text-[11px] font-semibold leading-none tabular-nums text-ws-paper">{active.length}</span>}
          </button>
        }
        footer={
          <div className="@container/filters">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={addRule} className="inline-flex h-9 items-center gap-2 px-3 text-[13px] font-semibold text-ws-ink">
                <DesignIcon name="plus" size={13} />
                Add a filter
              </button>
              {matchLine && <span className="flex-1 text-[13px] text-ws-ink-3 @max-[560px]/filters:hidden">{matchLine}</span>}
              {!matchLine && <span className="flex-1 @max-[560px]/filters:hidden" />}
              <span className="hidden @max-[560px]/filters:block @max-[560px]/filters:flex-1" />
              <Button type="button" variant="outline" onClick={clear}>Clear</Button>
              <Button type="button" className="@max-[560px]/filters:w-full" onClick={done}>{doneLabel}</Button>
            </div>
          </div>
        }
      >
        <div className="flex items-center gap-2">
          <strong className="flex-1 text-[14px] font-bold">Filters</strong>
          <span className="text-[13px] text-ws-ink-3">Show rows that match</span>
          <SegmentedControl label="Match all or any" options={MATCH_OPTIONS} value={state.match} onChange={(match: FilterMatch) => commit({ ...state, match })} />
        </div>
        <div className="@container/filters flex flex-col gap-0.5">
          {state.rules.map((rule, index) => (
            <FilterRuleRow
              key={index}
              id={`filter-value-${index}`}
              rule={rule}
              lead={index === 0 ? 'Where' : state.match === 'all' ? 'and' : 'or'}
              fields={fields}
              field={fieldByName.get(rule.field)}
              currency={currency}
              error={tried ? filterRuleError(rule) : ''}
              onChange={(patch) => patchRule(index, patch)}
              onChangeField={(fieldname) => changeField(index, fieldname)}
              onRemove={() => removeRule(index)}
            />
          ))}
        </div>
        {state.rules.length === 0 && <p className="text-[13px] text-ws-ink-3">{`No filters yet. Every ${recordNoun(doctype, 1)} shows.`}</p>}
      </Popover>
    </div>
  )
}
