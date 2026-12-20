import { useEffect, useState } from 'react'
import type { Field } from '@/types/undakit'
import { Input, SelectField, Textarea } from '@/components/views/StudioPrimitives'
import { Field as LabeledField, type FieldMark } from '@/components/ui/field'
import { LinkField } from './LinkField'
import { ChildTableEditor } from './ChildTableEditor'
import type { LineEntryLayout } from '@/generated/engine-v2'
import { DecimalInput } from './DecimalInput'
import { MoneyInput } from '@/components/ui/money-input'
import { AttachmentField } from './AttachmentField'
import { DatePicker } from '@/components/ui/date-picker'
import { fetchUserDirectory, fetchUserDirectoryByNames, type UserDirectoryEntry } from '@/lib/api/system'
import { cn } from '@/lib/utils'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import {
  getFieldConstraintHint,
  isFieldRequired,
  isFieldVisible,
} from './form-runtime'
import { useBusinessCatalog } from '@/lib/business-catalog-context'
import { Checkbox } from '@/components/ui/checkbox'

interface FieldRendererProps {
  field: Field
  value: any
  onChange: (fieldname: string, value: any) => void
  onRowsChange?: (fieldname: string, rows: Record<string, any>[]) => void
  disabled: boolean
  error?: string
  /** Constraint messages show once the field has been left (or submitted); a server or submit error always shows. */
  touched?: boolean
  compact?: boolean
  /** Grid-cell mode: the column header names the control, so the label stays in the accessibility tree only. */
  hideLabel?: boolean
  formData?: Record<string, any>
  childErrors?: Record<number, Record<string, string>>
  sectionTitle?: string
  lineEntry?: LineEntryLayout
}

/** Negative amounts are allowed unless a `min` constraint of zero or more rules them out. */
function allowsNegative(field: Field): boolean {
  return !(field.constraints ?? []).some((c) => c.type === 'min' && Number(c.value) >= 0)
}

function preventInvalidNumericKey(event: React.KeyboardEvent<HTMLInputElement>, integer: boolean) {
  if (['e', 'E', '+'].includes(event.key) || (integer && event.key === '.')) event.preventDefault()
}

function preventInvalidNumericPaste(event: React.ClipboardEvent<HTMLInputElement>, integer: boolean) {
  const pasted = event.clipboardData.getData('text')
  const pattern = integer ? /^-?\d+$/ : /^-?(?:\d+(?:\.\d*)?|\.\d+)$/
  if (!pattern.test(pasted.trim())) event.preventDefault()
}

export function FieldRenderer({
  field,
  value,
  onChange,
  onRowsChange,
  disabled,
  error,
  touched = true,
  hideLabel,
  formData = {},
  childErrors,
  sectionTitle,
  lineEntry,
}: FieldRendererProps) {
  const catalog = useBusinessCatalog()
  const fieldname = field.fieldname
  const required = isFieldRequired(field, formData)
  const label = field.label + (required ? (hideLabel ? ', required' : ' (required)') : '')
  const id = `field-${fieldname}`
  // Grid cells: no width cap, 48px touch targets, numbers right-aligned like their column header.
  const cap = (max: string) => (hideLabel ? undefined : max)
  const cellControl = hideLabel ? 'touch:h-12' : undefined
  const cellNumber = hideLabel ? 'touch:h-12 text-right' : undefined
  const message = error || (touched ? getFieldConstraintHint(field, value, formData) : null) || undefined
  // Form fields name both states in words; grid cells keep the column header as their only label.
  const mark: FieldMark = required ? 'required' : hideLabel ? 'none' : 'optional'
  const shell = { id, label: field.label, mark, labelHidden: hideLabel, error: message }

  if (!isFieldVisible(field, formData)) {
    return null
  }

  switch (field.fieldtype) {
    case 'User':
      return <UserField field={field} value={value} onChange={onChange} disabled={disabled} error={message} hideLabel={hideLabel} />
    case 'Data': {
      // A newline-delimited options list makes a Data field a constrained
      // choice without changing its stored column type.
      if (field.options?.includes('\n')) {
        const options = field.options.split('\n').map((option) => option.trim()).filter(Boolean)
        return (
          <LabeledField {...shell} className={cap('max-w-md')}>
            <SelectField
              wrapperClassName="w-full"
              className={cellControl ? `w-full ${cellControl}` : 'w-full'}
              value={value || (required ? options[0] : '') || ''}
              required={required}
              onChange={(event) => onChange(fieldname, event.target.value)}
              disabled={disabled || field.read_only}
            >
              {!required && <option value="">None</option>}
              {options.map((option) => <option key={option} value={option}>{option}</option>)}
            </SelectField>
          </LabeledField>
        )
      }

      const type =
        field.options === 'Email' ? 'email' :
        field.options === 'Phone' ? 'tel' :
        field.options === 'URL' ? 'url' : 'text'
      return (
        <LabeledField {...shell}>
          {field.read_only ? (
            <div className="flex min-h-[2.5rem] items-center rounded-md border border-transparent bg-muted/30 px-3 py-2 text-sm">
              {value != null && value !== '' ? (
                field.options === 'URL' ? (
                  <a href={String(value)} target="_blank" rel="noreferrer" className="truncate text-brand underline underline-offset-2">
                    {String(value)}
                  </a>
                ) : String(value)
              ) : <span className="text-muted-foreground">—</span>}
            </div>
          ) : (
            field.options === 'Phone' ? (
              <MoneyInput kind="phone" value={value} onValueChange={(next) => onChange(fieldname, next)} disabled={disabled} />
            ) : (
              <Input
                className={cellControl}
                type={type}
                value={value ?? ''}
                onChange={(e) => onChange(fieldname, e.target.value)}
                disabled={disabled}
                placeholder={field.description || field.label}
              />
            )
          )}
        </LabeledField>
      )
    }

    case 'Text':
      return (
        <LabeledField {...shell}>
          {field.read_only ? (
            <div className="min-h-[2.5rem] rounded-md border border-transparent bg-muted/30 px-3 py-2 text-sm">
              {value != null && value !== '' ? String(value) : <span className="text-muted-foreground">—</span>}
            </div>
          ) : (
            <Textarea
              value={value ?? ''}
              onChange={(e) => onChange(fieldname, e.target.value)}
              disabled={disabled}
              placeholder={field.description || field.label}
              rows={4}
            />
          )}
        </LabeledField>
      )

    case 'Int':
      return (
        <LabeledField {...shell}>
          {field.read_only ? (
            <div className="flex min-h-[2.5rem] items-center rounded-md border border-transparent bg-muted/30 px-3 py-2 text-sm">
              {value != null && value !== '' ? String(value) : <span className="text-muted-foreground">—</span>}
            </div>
          ) : (
            <Input
              type="number"
              step="1"
              className={cn('[&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [-moz-appearance:textfield]', cellNumber)}
              value={value ?? ''}
              onChange={(e) => onChange(fieldname, e.target.value === '' ? null : parseInt(e.target.value, 10))}
              onKeyDown={(event) => preventInvalidNumericKey(event, true)}
              onPaste={(event) => preventInvalidNumericPaste(event, true)}
              inputMode="numeric"
              disabled={disabled}
            />
          )}
        </LabeledField>
      )

    case 'Currency':
      return <CurrencyFieldControl field={field} value={value} onChange={onChange} disabled={disabled} error={message} hideLabel={hideLabel} />

    case 'Float':
    case 'Percent':
      return (
        <LabeledField {...shell}>
          <DecimalInput
            className={cn('tabular-nums', cellNumber)}
            value={value}
            precision={typeof field.precision === 'number' ? field.precision : undefined}
            minFraction={2}
            allowNegative={allowsNegative(field)}
            onValueChange={(next) => onChange(fieldname, next == null ? null : Number(next))}
            disabled={disabled || field.read_only}
          />
        </LabeledField>
      )

    case 'Check': {
      // A checkbox names itself after the box, so it keeps its label beside the box, not above it.
      return (
        <div className="space-y-1.5">
          <Checkbox
            id={id}
            checked={!!value}
            onChange={(event) => onChange(fieldname, event.target.checked)}
            disabled={disabled || field.read_only}
            aria-label={hideLabel ? label : undefined}
            aria-invalid={message ? true : undefined}
            aria-describedby={message ? `${id}-error` : undefined}
          >
            {hideLabel ? undefined : label}
          </Checkbox>
          {message && <p id={`${id}-error`} className="text-xs font-semibold text-ws-red">{message}</p>}
        </div>
      )
    }

    case 'Select': {
      const options = field.options
        ? field.options.split('\n').filter((o) => o.trim() !== '')
        : []
      return (
        <LabeledField {...shell} className={cap('max-w-md')}>
          <SelectField
            wrapperClassName="w-full"
            className={cellControl ? `w-full ${cellControl}` : 'w-full'}
            value={value || (required ? options[0]?.trim() : '') || ''}
            required={required}
            onChange={(event) => onChange(fieldname, event.target.value)}
            disabled={disabled || field.read_only}
          >
            {!required && <option value="">None</option>}
            {options.map((opt) => <option key={opt} value={opt.trim()}>{opt.trim()}</option>)}
          </SelectField>
        </LabeledField>
      )
    }

    case 'Date':
      return (
        <LabeledField {...shell} className={cap('max-w-md')}>
          <DatePicker
            id={id}
            label={label}
            mode="date"
            value={value ?? ''}
            onChange={(nextValue) => onChange(fieldname, nextValue)}
            disabled={disabled}
            readOnly={field.read_only}
          />
        </LabeledField>
      )

    case 'Datetime':
      return (
        <LabeledField {...shell} className={cap('max-w-md')}>
          <DatePicker
            id={id}
            label={label}
            mode="datetime"
            value={value ?? ''}
            onChange={(nextValue) => onChange(fieldname, nextValue)}
            disabled={disabled}
            readOnly={field.read_only}
          />
        </LabeledField>
      )

    case 'Time':
      return (
        <LabeledField {...shell}>
          <Input
            className={cellControl}
            type="time"
            value={value ?? ''}
            onChange={(e) => onChange(fieldname, e.target.value)}
            disabled={disabled || field.read_only}
          />
        </LabeledField>
      )

    case 'Password':
      return (
        <LabeledField {...shell}>
          <Input
            className={cellControl}
            type="password"
            value={value ?? ''}
            onChange={(e) => onChange(fieldname, e.target.value)}
            disabled={disabled || field.read_only}
            placeholder="Enter a password"
          />
        </LabeledField>
      )

    case 'JSON':
      return (
        <LabeledField {...shell}>
          <Textarea
            value={typeof value === 'string' ? value : JSON.stringify(value ?? {}, null, 2)}
            onChange={(e) => {
              try {
                onChange(fieldname, JSON.parse(e.target.value))
              } catch {
                onChange(fieldname, e.target.value)
              }
            }}
            disabled={disabled || field.read_only}
            rows={6}
            className="font-mono text-xs"
          />
        </LabeledField>
      )

    case 'Link':
    case 'Dynamic Link':
      return (
        <LinkField
          field={field}
          value={value}
          onChange={onChange}
          disabled={disabled || field.read_only}
          error={message}
          hideLabel={hideLabel}
          catalog={catalog}
        />
      )

    case 'Attach':
    case 'Attach Image':
    case 'Attach Audio':
      return (
        <AttachmentField
          field={field}
          value={value}
          onChange={onChange}
          disabled={disabled || field.read_only}
          error={message}
          label={label}
          id={id}
          labelClass={cn(hideLabel && 'sr-only')}
          gapClass={hideLabel ? '' : 'space-y-1.5'}
        />
      )

    case 'Section Break':
      return (
        <div className="pb-2 pt-4">
          <h3 className="border-b pb-1 text-lg font-semibold">{field.label || 'Section'}</h3>
        </div>
      )

    case 'Column Break':
      return <div className="w-4" />

    case 'Heading':
      return <h4 className="pt-3 text-base font-semibold text-muted-foreground">{field.label}</h4>

    case 'Table':
      return (
        <div id={id} tabIndex={-1}>
          {error && <p className="mb-2 text-sm text-destructive">{error}</p>}
          <ChildTableEditor
            field={field}
            value={Array.isArray(value) ? value : []}
            onChange={onChange}
            onRowsChange={onRowsChange}
            disabled={disabled}
            errors={childErrors}
            sectionTitle={sectionTitle}
            lineEntry={lineEntry}
          />
        </div>
      )

    default:
      return (
        <LabeledField {...shell}>
          <Input
            className={cellControl}
            type="text"
            value={value ?? ''}
            onChange={(e) => onChange(fieldname, e.target.value)}
            disabled={disabled || field.read_only}
          />
          <p className="text-xs text-muted-foreground">Type: {field.fieldtype}</p>
        </LabeledField>
      )
  }
}

function CurrencyFieldControl({
  field,
  value,
  onChange,
  disabled,
  error,
  hideLabel,
}: {
  field: Field
  value: unknown
  onChange: (fieldname: string, value: any) => void
  disabled: boolean
  error?: string
  hideLabel?: boolean
}) {
  const settings = useSiteSettings()
  const currency = settings.data?.currency || 'KES'
  const precision = resolvePrecision(field.precision, settings.data?.currency_precision)
  const id = `field-${field.fieldname}`
  return (
    <LabeledField id={id} label={field.label} mark={field.reqd ? 'required' : 'none'} labelHidden={hideLabel} error={error} className={cn(!hideLabel && 'max-w-sm')}>
      {field.read_only ? (
        <div id={id} className="flex min-h-10 items-center rounded-md border border-input bg-muted/40 px-3 py-2 text-sm font-medium tabular-nums">
          {value != null && value !== '' ? formatCurrency(value, currency, precision) : <span className="text-muted-foreground">—</span>}
        </div>
      ) : (
        <MoneyInput
          className={cn(hideLabel && 'touch:h-12')}
          value={value}
          currency={currency}
          precision={precision}
          allowNegative={allowsNegative(field)}
          onValueChange={(next) => onChange(field.fieldname, next)}
          disabled={disabled}
        />
      )}
    </LabeledField>
  )
}

// The user list loads when the field opens. Closed, the field reads only the user it holds, if any.
async function loadUsers(open: boolean, term: string, value: string | number | null | undefined): Promise<UserDirectoryEntry[]> {
  if (open) return fetchUserDirectory({ search: term || undefined, limit: 25 })
  if (!value) return []
  const name = String(value)
  return (await fetchUserDirectoryByNames([name])).filter((user) => user.name === name)
}

function UserField({ field, value, onChange, disabled, error, hideLabel }: FieldRendererProps) {
  const [users, setUsers] = useState<UserDirectoryEntry[] | null>(null)
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  useEffect(() => {
    let active = true
    const term = search.trim()
    const timer = window.setTimeout(async () => {
      try {
        const results = await loadUsers(open, term, value)
        if (active) setUsers(results)
      } catch {
        if (active) setUsers([])
      }
    }, open && term ? 250 : 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [open, search, value])
  const selected = (users ?? []).find((user) => user.name === value)
  const displayValue = open ? search : selected ? (selected.full_name || selected.email || selected.name) : value ? 'Workspace user unavailable' : ''
  return (
    <LabeledField id={`field-${field.fieldname}`} label={field.label} mark={field.reqd ? 'required' : 'none'} labelHidden={hideLabel} error={error}>
      <div className="relative">
        <Input
          id={`field-${field.fieldname}`}
          role="combobox"
          aria-expanded={open}
          aria-controls={`field-${field.fieldname}-options`}
          autoComplete="off"
          className={hideLabel ? 'touch:h-12' : undefined}
          placeholder={users === null ? 'Loading users…' : 'Search users by name or email'}
          value={displayValue}
          onFocus={() => { setOpen(true); setSearch('') }}
          onChange={(event) => { setSearch(event.target.value); setOpen(true) }}
          onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false) }}
          disabled={disabled || field.read_only}
        />
        {open && !disabled && !field.read_only && <div id={`field-${field.fieldname}-options`} role="listbox" className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border bg-popover p-1 shadow-md">
          {(users ?? []).length === 0 ? <p className="py-4 text-center text-sm text-muted-foreground">{users === null ? 'Loading users…' : search.trim() ? 'No matching users.' : 'No active workspace users.'}</p> : (users ?? []).map((user) => (
            <button key={user.name} type="button" role="option" aria-selected={user.name === value} onMouseDown={(event) => event.preventDefault()} onClick={() => { onChange(field.fieldname, user.name); setSearch(''); setOpen(false) }} className="flex w-full flex-col rounded-sm px-2 py-1.5 text-left hover:bg-accent">
              <span className="truncate text-sm">{user.full_name || user.email || user.name}</span>
              {user.email && user.full_name && <span className="truncate text-xs text-muted-foreground">{user.email}</span>}
            </button>
          ))}
        </div>}
      </div>
    </LabeledField>
  )
}
