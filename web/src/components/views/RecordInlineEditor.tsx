import React from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { MoneyInput } from '@/components/ui/money-input'
import { DesignIcon } from '@/components/ui/design-icon'
import { Button, Input, SelectField } from './StudioPrimitives'
import { LinkField } from '../forms/LinkField'
import type { Field } from '@/types/undakit'
import { isCheckedValue, quickEntryInputType } from './record-table-cell'

const NUMERIC_TYPES = ['Currency', 'Int', 'Float', 'Percent']

export interface RecordInlineEditorProps {
  field: Field
  value: string
  ariaLabel: string
  currency: string
  precisionOf: (field: Field) => number
  saving: boolean
  // Key of this cell for the blur guard: `${row.name}:${field}`.
  editKey: string
  onChange: (value: string) => void
  onSave: (chosen?: string) => void
  onBlur: (editKey: string) => void
  onCancel: (editKey?: string) => void
}

// The control shown while a table cell is being edited in place. Enter saves, Esc cancels, blur saves.
export function RecordInlineEditor({ field, value, ariaLabel, currency, precisionOf, saving, editKey, onChange, onSave, onBlur, onCancel }: RecordInlineEditorProps) {
  const numeric = NUMERIC_TYPES.includes(field.fieldtype)
  const sharedProps = {
    autoFocus: true,
    'aria-label': ariaLabel,
    onClick: (event: React.MouseEvent) => event.stopPropagation(),
    onBlur: () => onBlur(editKey),
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => {
      event.stopPropagation()
      if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() }
      if (event.key === 'Escape') { event.preventDefault(); onCancel(editKey) }
    },
    className: `box-border h-[calc(var(--ws-row-h)-8px)] touch:h-12 min-w-0 w-full rounded-md border-2 border-ws-accent bg-ws-paper px-2 text-sm shadow-none ring-0 focus-visible:ring-0 focus-visible:outline-none ${numeric ? 'text-right tabular-nums' : 'text-left'}`,
  }
  if (field.fieldtype === 'Check') return <Checkbox aria-label={ariaLabel} onBlur={sharedProps.onBlur} onKeyDown={sharedProps.onKeyDown} checked={isCheckedValue(value)} onChange={(event) => onChange(event.target.checked ? '1' : '0')} />
  if (field.fieldtype === 'Link') return <div className="flex min-w-0 items-center gap-1" onClick={(event) => event.stopPropagation()}><LinkField field={field} value={value} onChange={(_, nextValue) => onChange(String(nextValue ?? ''))} disabled={saving} compact hideLabel onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); onSave() } if (event.key === 'Escape') { event.preventDefault(); onCancel() } }} /><Button type="button" size="icon" variant="ghost" className="h-8 w-8 touch:size-12 shrink-0" aria-label={`Save ${field.label}`} title="Save" onClick={() => onSave()}><DesignIcon name="check" size={16} /></Button></div>
  if (field.fieldtype === 'Currency') return <div onClick={(event) => event.stopPropagation()}><MoneyInput cell autoFocus aria-label={ariaLabel} currency={currency} precision={precisionOf(field)} value={value} onValueChange={(next) => onChange(next ?? '')} onBlur={sharedProps.onBlur} onKeyDown={sharedProps.onKeyDown} /></div>
  if (field.fieldtype === 'Select') return <div onClick={(event) => event.stopPropagation()}><SelectField aria-label={ariaLabel} autoOpen className="h-9 min-w-0 rounded-none border-0 bg-transparent px-0 shadow-none" value={value} onChange={(event) => onSave(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onCancel(editKey) } }}><option value="">None</option>{(field.options || '').split('\n').map((option) => option.trim()).filter(Boolean).map((option) => <option key={option} value={option}>{option}</option>)}</SelectField></div>
  if (field.fieldtype === 'Date' || (field.fieldtype as string) === 'Datetime') return <div onClick={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === 'Escape') event.stopPropagation() }}><DatePicker id={`inline-${editKey.replace(":", "-")}`} label={ariaLabel} mode={field.fieldtype === 'Datetime' ? 'datetime' : 'date'} value={value} compact defaultOpen onChange={(next) => onChange(next)} onOpenChange={(open) => { if (!open) onSave() }} /></div>
  return <Input {...sharedProps} type={quickEntryInputType(field)} step={field.fieldtype === 'Datetime' ? 1 : ['Float', 'Currency', 'Percent'].includes(field.fieldtype) ? 'any' : undefined} value={value} onChange={(event) => onChange(event.target.value)} />
}
