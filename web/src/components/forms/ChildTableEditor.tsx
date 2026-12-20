import { useEffect, useMemo, useRef, useState } from 'react'
import { doctypeSchemaQuery } from '@/lib/api/doctype-schema'
import { useQuery } from '@tanstack/react-query'
import { fetchDocument } from '@/lib/api/resources'
import { FieldRenderer } from './FieldRenderer'
import { Button } from '@/components/views/StudioPrimitives'
import { Plus } from 'lucide-react'
import { applyComputedFields } from '@/lib/computed-fields'
import { findDependencies } from '@/lib/expression-eval'
import { EditableGrid } from './EditableGrid'
import { constraintMessages, currencyTotals } from './child-totals'
import type { Field } from '@/types/undakit'
import type { LineEntryLayout } from '@/generated/engine-v2'
import { applyLineLayout } from './line-layout'

const GRID_NATIVE = new Set(['Data', 'Int', 'Float', 'Date'])

interface ChildTableEditorProps {
  field: Field
  value: Record<string, any>[]
  onChange: (fieldname: string, value: Record<string, any>[]) => void
  onRowsChange?: (fieldname: string, rows: Record<string, any>[]) => void
  disabled: boolean
  errors?: Record<number, Record<string, string>>
  sectionTitle?: string
  lineEntry?: LineEntryLayout
}

export function ChildTableEditor({ field, value, onChange, onRowsChange, disabled, errors, sectionTitle, lineEntry }: ChildTableEditorProps) {
  const labelRepeatsSection = sectionTitle?.trim().toLocaleLowerCase() === field.label.trim().toLocaleLowerCase()
  const childDoctype = field.options // "Order Item"
  const rows: Record<string, any>[] = value ?? []
  const [localRows, setLocalRows] = useState<Record<string, any>[]>(rows)
  const latestRows = useRef<Record<string, any>[]>(rows)
  const linkedLookupGeneration = useRef(new Map<string, number>())
  const nextLookupGeneration = useRef(0)
  const [linkedFieldErrors, setLinkedFieldErrors] = useState<Record<number, Record<string, string>>>({})

  const schemaQuery = useQuery({
    ...doctypeSchemaQuery(childDoctype),
    enabled: !!childDoctype && !field.child_fields,
  })

  const childFields: Field[] = useMemo(() =>
    (field.child_fields ?? schemaQuery.data?.doctype?.fields)?.filter(
      (f: Field) =>
        !['Section Break', 'Column Break', 'Heading', 'Table'].includes(f.fieldtype),
    ) ?? [], [field.child_fields, schemaQuery.data?.doctype?.fields])

  const calculateCompleteRow = (row: Record<string, any>) => {
    const calculated = applyComputedFields(childFields, row)
    for (const computedField of childFields.filter((childField) => childField.computed)) {
      const missingInput = findDependencies(computedField.computed || '').some((dependency) =>
        row[dependency] === null || row[dependency] === undefined || row[dependency] === '',
      )
      if (missingInput) calculated[computedField.fieldname] = ''
    }
    return calculated
  }

  useEffect(() => {
    const nextRows = Array.isArray(value) ? value : []
    const calculatedRows = nextRows.map(calculateCompleteRow)
    latestRows.current = calculatedRows
    setLocalRows(calculatedRows)
    if (JSON.stringify(calculatedRows) !== JSON.stringify(nextRows)) {
      onChange(field.fieldname, calculatedRows)
      onRowsChange?.(field.fieldname, calculatedRows)
    }
  }, [value, childFields])

  const updateRows = (newRows: Record<string, any>[]) => {
    latestRows.current = newRows
    setLocalRows(newRows)
    onChange(field.fieldname, newRows)
    onRowsChange?.(field.fieldname, newRows)
  }

  const addRow = () => {
    const newRow: Record<string, any> = {}
    childFields.forEach((f) => {
      if (f.default) newRow[f.fieldname] = f.default
    })
    updateRows([...localRows, newRow])
  }

  const removeRow = (idx: number) => {
    // Row indices shift after deletion; invalidate pending lookups before
    // removing a row so an older product request cannot update its neighbor.
    linkedLookupGeneration.current.clear()
    setLinkedFieldErrors({})
    updateRows(localRows.filter((_, i) => i !== idx))
  }

  const updateRow = (idx: number, fieldname: string, val: any) => {
    const changedField = childFields.find((f) => f.fieldname === fieldname)
    const linkedFields = changedField && (changedField.fieldtype === 'Link' || changedField.fieldtype === 'Dynamic Link')
      ? childFields.filter((f) => f.linked_field?.startsWith(fieldname + '.'))
      : []
    const updated = localRows.map((row, i) =>
      i === idx ? { ...row, [fieldname]: val } : row,
    )
    setLinkedFieldErrors((current) => {
      const rowErrors = current[idx]
      if (!rowErrors?.[fieldname]) return current
      const nextRowErrors = { ...rowErrors }
      delete nextRowErrors[fieldname]
      const next = { ...current }
      if (Object.keys(nextRowErrors).length) next[idx] = nextRowErrors
      else delete next[idx]
      return next
    })
    // Clear dependent values immediately. Keeping the previous product's price
    // while a new lookup is pending can silently produce the wrong line amount.
    for (const linkedField of linkedFields) updated[idx][linkedField.fieldname] = ''
    if (linkedFields.length) {
      setLinkedFieldErrors((current) => {
        const next = { ...current }
        delete next[idx]
        return next
      })
    }

    // Apply computed field expressions from the changed values.
    updated[idx] = calculateCompleteRow(updated[idx])
    updateRows(updated)

    // Generic linked_field auto-population: when a Link field changes,
    // fetch the linked document and populate fields that reference it.
    if (changedField && linkedFields.length) {
      const targetDoctype = changedField.options
      const lookupKey = `${idx}:${fieldname}`
      const generation = ++nextLookupGeneration.current
      linkedLookupGeneration.current.set(lookupKey, generation)
      if (val && targetDoctype) {
        fetchDocument(targetDoctype, val).then((doc) => {
          if (linkedLookupGeneration.current.get(lookupKey) !== generation) return
          const currentRows = latestRows.current
          if (currentRows[idx]?.[fieldname] !== val) return
          const nextRows = currentRows.map((row, index) => {
            if (index !== idx) return row
            const newRow = { ...row }
            const rowErrors: Record<string, string> = {}
            for (const linked of linkedFields) {
              const sourceField = linked.linked_field!.slice(fieldname.length + 1)
              const sourceValue = doc[sourceField]
              if (sourceValue !== undefined && sourceValue !== null && sourceValue !== '') {
                newRow[linked.fieldname] = sourceValue
              } else {
                rowErrors[linked.fieldname] = `${changedField.label} has no ${sourceField.replaceAll('_', ' ')} value. Enter it manually.`
              }
            }
            setLinkedFieldErrors((current) => ({ ...current, [idx]: rowErrors }))
            return calculateCompleteRow(newRow)
          })
          updateRows(nextRows)
        }).catch(() => {
          if (linkedLookupGeneration.current.get(lookupKey) !== generation) return
          const currentRows = latestRows.current
          if (currentRows[idx]?.[fieldname] !== val) return
          setLinkedFieldErrors((current) => ({
            ...current,
            [idx]: Object.fromEntries(linkedFields.map((linked) => [linked.fieldname, `Could not load ${changedField.label} details. Enter ${linked.label.toLowerCase()} manually.`])),
          }))
        })
      }
    }
  }

  if (schemaQuery.isLoading) {
    return (
      <div className="space-y-2">
        <div className="uk-placeholder h-8 w-48" aria-label="Loading child table" />
        <div className="uk-placeholder h-24 w-full" />
      </div>
    )
  }

  const layout = applyLineLayout(childFields, lineEntry, field.fieldname)
  const totals = currencyTotals(childFields, localRows)
  const hints = childFields.flatMap((cf) => constraintMessages(cf).map((m) => `${cf.label}: ${m}`))

  const rowErrors = (idx: number) => errors?.[idx] ?? {}

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <h4 className={labelRepeatsSection ? 'sr-only' : 'text-sm font-semibold'}>{field.label}</h4>
          <p className="text-xs text-muted-foreground">
            {localRows.length === 0
              ? `No ${childDoctype || 'items'} yet`
              : `${localRows.length} ${localRows.length === 1 ? 'row' : 'rows'}`}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={addRow}
          disabled={disabled}
          type="button"
          className="w-full sm:w-auto"
        >
          <Plus className="mr-1 h-3.5 w-3.5" />
          Add Row
        </Button>
      </div>

      {localRows.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-muted/20 p-5 text-center sm:p-8">
          <p className="text-sm font-medium">Start adding {childDoctype || 'items'}</p>
          <Button variant="outline" size="sm" onClick={addRow} disabled={disabled} type="button" className="mt-4 w-full sm:w-auto">
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add first row
          </Button>
        </div>
      ) : (
        <EditableGrid
          label={field.label}
          defaultFocusColumn={layout.focusColumn}
          columns={layout.columns.map((cf) => ({ ...cf, read_only: cf.read_only || disabled }))}
          rows={localRows.map((r) => Object.fromEntries(layout.columns.map((cf) => [cf.fieldname, r[cf.fieldname] == null ? '' : String(r[cf.fieldname])])))}
          onAddRow={addRow}
          onRemove={disabled ? undefined : removeRow}
          rowErrors={(i) => ({ ...linkedFieldErrors[i], ...rowErrors(i) })}
          onChange={(i, fn, v) => {
            const t = childFields.find((cf) => cf.fieldname === fn)?.fieldtype
            updateRow(i, fn, v !== '' && (t === 'Int' || t === 'Float') ? Number(v) : v)
          }}
          renderCell={(i, c) => {
            if (GRID_NATIVE.has(c.fieldtype)) return null
            const cf = childFields.find((f) => f.fieldname === c.fieldname)!
            return (
              <FieldRenderer
                field={cf}
                value={localRows[i]?.[cf.fieldname] ?? null}
                onChange={(fn, v) => updateRow(i, fn, v)}
                disabled={disabled}
                error={rowErrors(i)[cf.fieldname] || linkedFieldErrors[i]?.[cf.fieldname]}
                compact
                hideLabel
              />
            )
          }}
        />
      )}

      {localRows.length > 0 && totals.length > 0 && (
        <dl data-testid="child-totals" className="flex flex-wrap justify-end gap-x-6 gap-y-1 border-t pt-2 text-sm">
          {totals.map((t) => (
            <div key={t.fieldname} className="flex gap-2">
              <dt className="text-muted-foreground">Total {t.label}</dt>
              <dd className="font-semibold tabular-nums">{t.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</dd>
            </div>
          ))}
        </dl>
      )}
      {hints.length > 0 && (
        <ul className="space-y-0.5 text-xs text-muted-foreground">
          {hints.map((h) => <li key={h}>{h}</li>)}
        </ul>
      )}
    </div>
  )
}
