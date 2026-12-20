import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { FieldRenderer } from '@/components/forms/FieldRenderer'
import { cellName, linkKey, useLinkTitles, type LinkRef } from '@/components/forms/link-titles'
import { isLayoutField } from '@/components/forms/FormSection'
import { buildFormSections, isFieldRequired, isFieldVisible } from '@/components/forms/form-runtime'
import { Badge } from '@/components/ui/badge'
import { DesignIcon } from '@/components/ui/design-icon'
import { fieldLabelClass } from '@/components/ui/field-label'
import { sitePath } from '@/lib/basepath'
import { fetchUserDirectoryByNames } from '@/lib/api/system'
import { userDisplayName } from '@/lib/user-display-name'
import { formatRecordHistoryValue } from '@/lib/formatters'
import { statusTone } from '@/lib/status-tone'
import { formatCurrency, resolvePrecision } from '@/lib/site-settings'
import { cn } from '@/lib/utils'
import type { DocType, Field, Workflow } from '@/types/undakit'
import { formatTableDate } from './table-format'
import { FileChip, PanelAttachmentDrop, PanelChildRows } from './PanelRowsEditor'

export interface RecordDetailsProps {
  doctype: DocType
  values: Record<string, unknown>
  editing: boolean
  currency: string
  /** The site's currency precision; a money field's own precision wins over it. */
  currencyPrecision?: number | null
  workflow?: Workflow
  fieldErrors: Record<string, string>
  /** Row fields per Table field name, from the child DocType schema; a table with none yet shows as loading. */
  childFields?: Record<string, Field[]>
  onChange: (fieldname: string, value: unknown) => void
  onRowsChange: (fieldname: string, rows: Record<string, unknown>[]) => void
}

// Selects with at most this many options show as chip radios; more use the select control.
const CHIP_LIMIT = 4

// Fields the details grid never draws: tables, attachments and totals get their own blocks; the rest are not shown here.
const GRID_EXCLUDED = new Set(['Table', 'Attach', 'Attach Image', 'Attach Audio', 'Password', 'JSON'])
const ATTACH_TYPES = new Set(['Attach', 'Attach Image', 'Attach Audio'])
const NUMERIC_TYPES = new Set(['Currency', 'Int', 'Float', 'Percent'])

interface BodySection {
  title: string
  fields: Field[]
}

// Computed money fields are the record's totals: they read as one block, never as grid fields.
function isTotal(field: Field): boolean {
  return Boolean(field.computed) && field.fieldtype === 'Currency'
}

// Fields before the first Section Break belong to the first section, so the body draws no heading of its own for them.
function bodySections(fields: Field[]): BodySection[] {
  const groups = buildFormSections(fields)
  const firstBreak = fields.findIndex((field) => field.fieldtype === 'Section Break' || field.fieldtype === 'Heading')
  const leading = fields.slice(0, firstBreak === -1 ? fields.length : firstBreak).some((field) => !isLayoutField(field.fieldtype))
  if (!leading || groups.length < 2) return groups
  const [first, second, ...rest] = groups
  return [{ title: second.title, fields: [...first.fields, ...second.fields] }, ...rest]
}

// A section's visible fields split into the blocks the details body draws. The totals block is passed in (the record's totals).
function sectionParts(fields: Field[], values: Record<string, unknown>, totals: Field[]) {
  const visible = fields.filter((field) => !field.hidden && isFieldVisible(field, values))
  return {
    grid: visible.filter((field) => !GRID_EXCLUDED.has(field.fieldtype) && !isTotal(field)),
    tables: visible.filter((field) => field.fieldtype === 'Table'),
    totals,
    files: visible.filter((field) => ATTACH_TYPES.has(field.fieldtype)),
  }
}

// A value as the panel reads it: money by the field's precision, dates as the list's table shows them.
function readValue(field: Field, value: unknown, currency: string, currencyPrecision?: number | null): string {
  if (field.fieldtype === 'Currency' && value != null && value !== '') return formatCurrency(value, currency, resolvePrecision(field.precision, currencyPrecision))
  if (field.fieldtype === 'Date' || field.fieldtype === 'Datetime') return formatTableDate(value, field.fieldtype)
  return formatRecordHistoryValue(value, field.fieldtype, currency)
}

function chipOptions(field: Field): string[] | null {
  if (field.fieldtype !== 'Select' || !field.options) return null
  const options = field.options.split('\n').map((option) => option.trim()).filter(Boolean)
  return options.length > 0 && options.length <= CHIP_LIMIT ? options : null
}

// The visible label. Inputs that name themselves (FieldRenderer) hide it from assistive tech; chip groups point at it.
function FieldLabel({ field, required, named }: { field: Field; required: boolean; named: boolean }) {
  return (
    <span id={`field-${field.fieldname}-label`} aria-hidden={named ? undefined : 'true'} className={fieldLabelClass}>
      {field.label}
      {required && <span className="font-normal">(required)</span>}
      {field.computed && (
        <span title={`Worked out from ${field.computed}`} className="inline-flex items-center gap-[3px] rounded bg-ws-surface-2 px-[5px] text-[11px] text-ws-ink-3">
          <DesignIcon name="fx" size={11} />
          auto
        </span>
      )}
    </span>
  )
}

// The read value: status as a pill, links underlined and navigable, empty as "Not set".
function ViewValue({ field, value, currency, currencyPrecision, workflow }: { field: Field; value: unknown; currency: string; currencyPrecision?: number | null; workflow?: Workflow }) {
  if (value == null || value === '') return <span className="min-h-[22px] text-sm text-ws-ink-3">Not set</span>
  if (field.fieldtype === 'Link' && field.options) {
    // The linked record opens in the list's panel (view mode), as the list does for its own rows.
    const target = `/workspace/${encodeURIComponent(field.options)}?record=${encodeURIComponent(String(value))}`
    return <a href={sitePath(target)} className="min-h-[22px] text-sm text-ws-ink underline decoration-ws-line-strong underline-offset-[3px] break-words"><LinkTitle doctype={field.options} name={cellName(value)} /></a>
  }
  // A select whose value is a workflow state reads as an inline status pill, at its own width.
  if (field.fieldtype === 'Select' && workflow?.states.some((state) => state.state === String(value))) {
    return <Badge tone={statusTone(value, { workflow })} className="self-start">{String(value)}</Badge>
  }
  return <span className="min-h-[22px] text-sm text-ws-ink tabular-nums break-words">{field.fieldtype === 'User' ? <UserName name={cellName(value)} /> : readValue(field, value, currency, currencyPrecision)}</span>
}

// A linked record's title (its DocType's title_field), or its name until known.
function LinkTitle({ doctype, name }: Readonly<{ doctype: string; name: string }>) {
  const titles = useLinkTitles([{ doctype, name }])
  return <>{titles.get(linkKey(doctype, name)) ?? name}</>
}

// A person's name, else their email, else the stored user id until known.
function UserName({ name }: Readonly<{ name: string }>) {
  const directory = useQuery({
    queryKey: ['user-directory', name],
    queryFn: () => fetchUserDirectoryByNames([name]),
    enabled: name !== '',
    staleTime: 5 * 60_000,
  })
  const entry = directory.data?.find((candidate) => candidate.name === name)
  return <>{userDisplayName(entry) ?? name}</>
}

function ChoiceChips({ field, value, options, onChange }: { field: Field; value: unknown; options: string[]; onChange: (value: string) => void }) {
  return (
    <div role="radiogroup" aria-labelledby={`field-${field.fieldname}-label`} className="flex flex-wrap gap-1">
      {options.map((option) => {
        const on = String(value ?? '') === option
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(option)}
            className={cn('h-[34px] rounded-lg border-[1.5px] px-3 text-sm font-semibold', on ? 'border-ws-accent bg-ws-sel' : 'border-ws-line-control')}
          >
            {option}
          </button>
        )
      })}
    </div>
  )
}

function DetailField({ field, props, required }: { field: Field; props: RecordDetailsProps; required: boolean }) {
  const value = props.values[field.fieldname]
  const error = props.fieldErrors[field.fieldname]
  const span = field.fieldtype === 'Text' ? 'col-span-2 @max-[760px]/ws:col-span-1' : ''
  const options = props.editing ? chipOptions(field) : null
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', span)}>
      <FieldLabel field={field} required={required} named={Boolean(options)} />
      {!props.editing && <ViewValue field={field} value={value} currency={props.currency} currencyPrecision={props.currencyPrecision} workflow={props.workflow} />}
      {props.editing && options && <ChoiceChips field={field} value={value} options={options} onChange={(next) => props.onChange(field.fieldname, next)} />}
      {props.editing && !options && (
        <FieldRenderer
          field={field}
          value={value}
          onChange={props.onChange}
          onRowsChange={props.onRowsChange}
          disabled={false}
          error={error}
          hideLabel
          formData={props.values}
        />
      )}
      {props.editing && options && error && <p role="alert" className="text-xs font-semibold text-ws-red">{error}</p>}
    </div>
  )
}

// Columns come from the row DocType's list-view fields when it marks any; otherwise every shown field.
function childColumns(fields: Field[]): Field[] {
  const shown = fields.filter((field) => !field.hidden && !isLayoutField(field.fieldtype) && !GRID_EXCLUDED.has(field.fieldtype))
  const listed = shown.filter((field) => field.in_list_view)
  return listed.length > 0 ? listed : shown
}

function rowsOf(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value as Record<string, unknown>[] : []
}

// A link cell reads the linked record's title; until it loads, or when it has none, the name.
function linkCellText(column: Field, value: unknown, titles: Map<string, string>): string | undefined {
  const name = cellName(value)
  if (column.fieldtype !== 'Link' || !column.options || !name) return undefined
  return titles.get(linkKey(column.options, name)) ?? name
}

function linkRefsOf(rows: Record<string, unknown>[], linkColumns: Field[]): LinkRef[] {
  return rows.flatMap((row) => linkColumns.flatMap((column) => {
    const name = cellName(row[column.fieldname])
    return column.options && name ? [{ doctype: column.options, name }] : []
  }))
}

// A child table: a read-only designed table, or the existing row editor in edit mode.
function ChildTable({ field, props }: { field: Field; props: RecordDetailsProps }) {
  const rows = rowsOf(props.values[field.fieldname])
  const rowFields = props.childFields?.[field.fieldname] ?? field.child_fields ?? []
  const columns = childColumns(rowFields)
  const linkColumns = columns.filter((column) => column.fieldtype === 'Link' && column.options)
  const linkTitles = useLinkTitles(props.editing ? [] : linkRefsOf(rows, linkColumns))
  if (!props.editing && rows.length === 0) return <span className="text-sm text-ws-ink-3">Not set</span>
  if (columns.length === 0) return <p role="status" className="text-sm text-ws-ink-3">{`Loading ${field.label.toLowerCase()}…`}</p>
  if (props.editing) {
    return (
      <PanelChildRows
        field={field}
        rows={rows}
        rowFields={rowFields}
        columns={columns}
        currency={props.currency}
        error={props.fieldErrors[field.fieldname]}
        formatValue={(column, value) => readValue(column, value, props.currency, props.currencyPrecision)}
        onRowsChange={props.onRowsChange}
      />
    )
  }
  return (
    <div className="overflow-x-auto rounded-[10px] border border-ws-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <table aria-label={field.label} className="w-full border-collapse text-sm tabular-nums">
        <thead>
          <tr className="h-[34px] bg-ws-surface-2">
            {columns.map((column) => (
              <th key={column.fieldname} scope="col" className={cn('px-2.5 text-left text-xs font-normal text-ws-ink-3', NUMERIC_TYPES.has(column.fieldtype) && 'text-right')}>
                {column.label}
                {column.computed && <span aria-hidden="true" title={column.computed} className="ml-1 text-[11px] italic">ƒx</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={String(row.name ?? rowIndex)} className="h-10 border-t border-ws-line-faint">
              {columns.map((column) => (
                <td key={column.fieldname} className={cn('px-2.5', NUMERIC_TYPES.has(column.fieldtype) && 'text-right', column.computed && 'font-semibold')}>
                  {linkCellText(column, row[column.fieldname], linkTitles) ?? readValue(column, row[column.fieldname], props.currency, props.currencyPrecision)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// The computed money fields as a right-aligned block; the last one reads as the total.
function TotalsBlock({ fields, props }: { fields: Field[]; props: RecordDetailsProps }) {
  // TODO(design-data): discount line label ("Discount 10%" needs the percent field; a user-entered discount is not a computed row yet).
  return (
    <div className="ml-auto flex w-[min(300px,100%)] flex-col gap-1.5 text-sm tabular-nums">
      {fields.map((field, index) => {
        const last = index === fields.length - 1
        return (
          <div key={field.fieldname} className={cn('flex justify-between gap-3', last && 'border-t border-ws-line pt-2 text-base font-bold')}>
            <span className={last ? undefined : 'text-ws-ink-3'}>{field.label}</span>
            <span>{readValue(field, props.values[field.fieldname], props.currency, props.currencyPrecision)}</span>
          </div>
        )
      })}
    </div>
  )
}

// An attached file as a chip; edit mode uses the upload control, with the stored file's chip beside it.
function AttachedFile({ field, props }: { field: Field; props: RecordDetailsProps }) {
  const value = props.values[field.fieldname]
  if (props.editing) return <PanelAttachmentDrop field={field} value={value} onChange={props.onChange} error={props.fieldErrors[field.fieldname]} />
  if (typeof value !== 'string' || value === '') return <span className="text-sm text-ws-ink-3">Not set</span>
  return <FileChip path={value} />
}

// The record's sections as the designed field grid, then its tables, totals and attachments. Edit mode swaps each value for its designed input.
export function RecordDetails(props: RecordDetailsProps) {
  const errorEntries = Object.entries(props.fieldErrors)
  const errorCount = errorEntries.length
  const summaryRef = useRef<HTMLDivElement>(null)
  const hasErrors = errorCount > 0
  // A save that finds errors moves focus to the summary; the summary links then jump to each field.
  useEffect(() => {
    if (hasErrors) summaryRef.current?.focus()
  }, [hasErrors])
  // The title is the panel header's in view mode (edit mode shows it as a field); the status is always the header's.
  const headerFields = new Set<string | undefined>([props.editing ? undefined : props.doctype.title_field, props.workflow?.state_field || 'status'])
  const groups = bodySections(props.doctype.fields ?? []).map((group) => ({ ...group, fields: group.fields.filter((field) => !headerFields.has(field.fieldname)) }))
  // The totals block sits in the section that holds the record's last computed money field (its total).
  const totals = groups.flatMap((group) => group.fields).filter((field) => isTotal(field) && !field.hidden && isFieldVisible(field, props.values))
  const totalsSection = groups.reduce((last, group, index) => (group.fields.some((field) => totals.includes(field)) ? index : last), -1)
  const sections = groups
    .map((group, index) => ({ title: group.title, ...sectionParts(group.fields, props.values, index === totalsSection ? totals : []) }))
    .filter((section) => section.grid.length + section.tables.length + section.totals.length + section.files.length > 0)
  return (
    <>
      {errorCount > 0 && (
        <div ref={summaryRef} tabIndex={-1} className="outline-none">
          <Alert summary={`Fix ${errorCount} ${errorCount === 1 ? 'thing' : 'things'} to save.`}>
            <ul className="m-0 list-disc pl-4">
              {errorEntries.map(([fieldname, message]) => (
                <li key={fieldname}>
                  <a
                    href={`#field-${fieldname}`}
                    className="font-semibold underline underline-offset-2"
                    onClick={(event) => { event.preventDefault(); document.getElementById(`field-${fieldname}`)?.focus() }}
                  >
                    {message}
                  </a>
                </li>
              ))}
            </ul>
          </Alert>
        </div>
      )}
      {sections.map((section, index) => (
        <section key={`${index}-${section.title}`} aria-label={section.title} className="flex flex-col gap-3">
          <h3 className="m-0 text-[13px] font-bold uppercase tracking-[0.04em] text-ws-ink-2">{section.title}</h3>
          {section.grid.length > 0 && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-3.5 @max-[760px]/ws:grid-cols-1">
              {section.grid.map((field) => (
                <DetailField key={field.fieldname} field={field} props={props} required={props.editing && isFieldRequired(field, props.values)} />
              ))}
            </div>
          )}
          {section.tables.map((field) => <ChildTable key={field.fieldname} field={field} props={props} />)}
          {section.totals.length > 0 && <TotalsBlock fields={section.totals} props={props} />}
          {section.files.map((field) => <AttachedFile key={field.fieldname} field={field} props={props} />)}
        </section>
      ))}
    </>
  )
}
