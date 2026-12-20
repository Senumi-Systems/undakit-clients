import { useId, useState } from 'react'
import { doctypeSchemaQuery } from '@/lib/api/doctype-schema'
import { useQuery } from '@tanstack/react-query'
import { isLayoutField } from '@/components/forms/FormSection'
import { attachmentUploadProps } from '@/components/forms/attachment-utils'
import { linkPickerDisplayFields, linkPickerSearchParams } from '@/components/forms/link-search'
import { humanizeIdentifier } from '@/components/layout/module-navigation'
import { Combobox } from '@/components/ui/combobox'
import { Upload } from '@/components/ui/upload'
import { DesignIcon } from '@/components/ui/design-icon'
import { attachmentUrl } from '@/lib/api/files'
import { fetchDocument, fetchList } from '@/lib/api/resources'
import { applyComputedFields } from '@/lib/computed-fields'
import { formatCurrency } from '@/lib/site-settings'
import { cn } from '@/lib/utils'
import type { Field } from '@/types/undakit'

// Number columns the panel edits in place; computed, linked and read-only columns stay as text.
const EDITABLE_TYPES = new Set(['Int', 'Float'])

function isEditableColumn(column: Field): boolean {
  return EDITABLE_TYPES.has(column.fieldtype) && !column.computed && !column.linked_field && !column.read_only
}

// The child DocType's fields that carry a value (not layout, not nested tables).
function valueFields(fields: Field[]): Field[] {
  return fields.filter((field) => !isLayoutField(field.fieldtype) && field.fieldtype !== 'Table')
}

export interface PanelChildRowsProps {
  field: Field
  rows: Record<string, unknown>[]
  /** The child DocType's fields: the link that adds rows, and the linked fields it fills. */
  rowFields: Field[]
  /** The columns the table shows, in order. */
  columns: Field[]
  currency: string
  error?: string
  formatValue: (column: Field, value: unknown) => string
  onRowsChange: (fieldname: string, rows: Record<string, unknown>[]) => void
}

// The designed child-row editor: number cells edit in place, a row removes, and a picker row adds a row from the link target.
export function PanelChildRows({ field, rows, rowFields, columns, currency, error, formatValue, onRowsChange }: PanelChildRowsProps) {
  const pickerId = useId()
  const [query, setQuery] = useState('')
  // The picker's list loads on first focus or typing, not on mount.
  const [touched, setTouched] = useState(false)
  const linkField = rowFields.find((candidate) => candidate.fieldtype === 'Link' && candidate.options)
  const target = linkField?.options ?? ''
  const targetLabel = target ? humanizeIdentifier(target).toLowerCase() : 'row'
  const linkedFields = linkField ? rowFields.filter((candidate) => candidate.linked_field?.startsWith(`${linkField.fieldname}.`)) : []
  // The link's linked fields name source fields on the target record ("product.selling_price" reads selling_price).
  const sourceOf = (linked: Field) => linked.linked_field!.slice(linkField!.fieldname.length + 1)

  const targetSchema = useQuery({
    ...doctypeSchemaQuery(target),
    enabled: Boolean(target),
  })
  const searchFields = [...new Set([...linkPickerDisplayFields(targetSchema.data?.doctype), ...linkedFields.map(sourceOf)])]
  const term = query.trim()
  const matches = useQuery({
    queryKey: ['resource', target, 'row-picker', term, searchFields.join(',')],
    queryFn: async () => (await fetchList(target, term ? linkPickerSearchParams(term, searchFields) : { limit: 10, fields: searchFields })).data,
    enabled: touched && Boolean(target) && targetSchema.isSuccess,
    staleTime: 30_000,
  })
  const options = (matches.data ?? []) as unknown as Record<string, unknown>[]

  const updateRow = (index: number, fieldname: string, value: unknown) => {
    onRowsChange(field.fieldname, rows.map((row, i) => (i === index ? applyComputedFields(valueFields(rowFields), { ...row, [fieldname]: value }) : row)))
  }

  const removeRow = (index: number) => {
    onRowsChange(field.fieldname, rows.filter((_, i) => i !== index))
  }

  // Choosing a target record adds a row with one of each number column and the linked fields filled from the record.
  const addRow = async (name: string) => {
    if (!linkField) return
    setQuery('')
    const source = linkedFields.length > 0 ? await fetchDocument(target, name).catch(() => null) : null
    const row: Record<string, unknown> = { [linkField.fieldname]: name }
    for (const column of rowFields) if (isEditableColumn(column)) row[column.fieldname] = 1
    for (const linked of linkedFields) {
      const value = source?.[sourceOf(linked)]
      if (value != null && value !== '') row[linked.fieldname] = value
    }
    onRowsChange(field.fieldname, [...rows, applyComputedFields(valueFields(rowFields), row)])
  }

  const subtitle = (option: Record<string, unknown>) => {
    const linked = linkedFields[0]
    const value = linked ? option[sourceOf(linked)] : undefined
    return value == null || value === '' ? '' : formatCurrency(value, currency, linked?.precision)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative rounded-[10px] border border-ws-line">
        <div className="overflow-x-auto rounded-t-[10px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <table aria-label={field.label} className="w-full border-collapse text-sm tabular-nums">
            <thead>
              <tr className="h-[34px] bg-ws-surface-2">
                {columns.map((column) => (
                  <th key={column.fieldname} scope="col" className={cn('px-2.5 text-left text-xs font-normal text-ws-ink-3', ['Currency', 'Int', 'Float', 'Percent'].includes(column.fieldtype) && 'text-right')}>{column.label}</th>
                ))}
                <th scope="col" className="w-9"><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const title = String(row[linkField?.fieldname ?? ''] ?? `row ${index + 1}`)
                return (
                  <tr key={String(row.name ?? index)} className="h-10 border-t border-ws-line-faint">
                    {columns.map((column) => (
                      <td key={column.fieldname} className={cn('px-2.5', ['Currency', 'Int', 'Float', 'Percent'].includes(column.fieldtype) && 'text-right', column.computed && 'font-semibold')}>
                        {isEditableColumn(column) ? (
                          <input
                            value={row[column.fieldname] == null ? '' : String(row[column.fieldname])}
                            inputMode="numeric"
                            aria-label={`${column.label} of ${title}`}
                            aria-invalid={error ? true : undefined}
                            onChange={(event) => {
                              const raw = event.target.value
                              const next = raw === '' || Number.isNaN(Number(raw)) ? raw : Number(raw)
                              updateRow(index, column.fieldname, next)
                            }}
                            className={cn('h-[30px] w-14 rounded-md border-[1.5px] bg-ws-paper px-1.5 text-right text-sm', error ? 'border-ws-red' : 'border-ws-line-control')}
                          />
                        ) : formatValue(column, row[column.fieldname])}
                      </td>
                    ))}
                    <td className="pr-1.5">
                      <button
                        type="button"
                        aria-label={`Remove ${title}`}
                        onClick={() => removeRow(index)}
                        className="grid size-7 place-items-center rounded-md text-ws-ink-3 hover:bg-ws-surface-2"
                      >
                        <span aria-hidden="true" className="text-base leading-none">×</span>
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {linkField && (
          <div className="relative flex items-center gap-2 border-t border-ws-line-faint p-2">
            <span className="grid size-4 shrink-0 place-items-center text-ws-ink-3"><DesignIcon name="search" size={16} /></span>
            <Combobox
              id={pickerId}
              label={`Add a ${targetLabel}`}
              className="flex-1"
              options={options.map((option) => ({ value: String(option.name), label: String(option.name), keyNumber: linkedFields.length > 0 ? subtitle(option) : undefined }))}
              displayValue=""
              query={query}
              onQueryChange={(next) => { setQuery(next); setTouched(true) }}
              onSelect={(option) => void addRow(option.value)}
              placeholder={`Add a ${targetLabel}: type a name or scan`}
              status={matches.isLoading ? 'Loading...' : 'No results.'}
            />
          </div>
        )}
      </div>
      {error && <p role="alert" className="text-xs font-semibold text-ws-red">{error}</p>}
    </div>
  )
}

/** An attached file as a chip (name and extension from its stored path); the same look in view and edit mode. */
export function FileChip({ path }: { path: string }) {
  const name = path.split('/').pop() || path
  const extension = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toUpperCase() : ''
  return (
    <a href={attachmentUrl(path)} target="_blank" rel="noreferrer" className="flex w-fit min-w-0 max-w-full items-center gap-2.5 rounded-[10px] border border-ws-line py-2 pl-2 pr-3 text-ws-ink">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-ws-surface-2 text-ws-ink-2"><DesignIcon name="doc" size={16} /></span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-semibold">{name}</span>
        {extension && <span className="text-xs text-ws-ink-3">{extension}</span>}
      </span>
    </a>
  )
}

export interface PanelAttachmentDropProps {
  field: Field
  /** The stored path, shown as a chip next to the target. */
  value?: unknown
  onChange: (fieldname: string, value: string) => void
  error?: string
}

// The attach target for a single Attach field: the stored file as a chip, then the library Upload zone (one file).
// A single Attach field holds one file; several files use the child-table pattern (one row per file).
export function PanelAttachmentDrop({ field, value, onChange, error }: PanelAttachmentDropProps) {
  const stored = typeof value === 'string' && value !== ''
  return (
    <div className="flex flex-col gap-1.5">
      {stored && <FileChip path={value} />}
      <Upload
        zoneTitle="Attach files"
        fieldtype={field.fieldtype}
        multiple={false}
        onUploaded={(uploaded) => onChange(field.fieldname, uploaded.path)}
        {...attachmentUploadProps(field)}
      />
      {error && <p role="alert" className="text-xs font-semibold text-ws-red">{error}</p>}
    </div>
  )
}
