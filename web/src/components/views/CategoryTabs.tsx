import { useState } from 'react'
import type { ViewComponentProps } from './registry'
import { cn } from '@/lib/utils'

const TAB = 'inline-flex min-h-12 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/**
 * CategoryTabs renders horizontal category filter tabs, scrolling sideways on a phone.
 * Tapping a category (or All) filters the sibling product_grid. A published register
 * (version 2) lists every row of its categories query, since the items it filters are
 * already narrowed; version 1 derives the tabs from the product rows.
 */
export default function CategoryTabs(props: ViewComponentProps) {
  const { data, config, onAction } = props
  const [selected, setSelected] = useState('')

  const rows = data?.data || []
  const groupField = config.bindings?.group_field || inferGroupField(rows)
  if (!groupField) return null
  const categoryState = props.resources?.categories
  const categoryRows = categoryState?.data?.data
  const labelField = config.bindings?.category_label_field
  const lookupRows = (Array.isArray(categoryRows) ? categoryRows : [])
    .filter((row: unknown): row is Record<string, unknown> => !!row && typeof row === 'object')
  const labelsByID = categoryState
    ? new Map(lookupRows
      .map((row) => [String(row.name || ''), String(row[labelField || ''] || '').trim()] as const)
      .filter(([id, label]) => id && label))
    : undefined
  const tabs = (config.version ?? 1) >= 2 && labelsByID
    ? [...labelsByID].map(([value, label]) => ({ value, label }))
    : categoryTabsFromRecords(rows, groupField, labelsByID)
  const choose = (value: string) => {
    setSelected(value)
    onAction('filter', { field: groupField, value, doctype: config.source_doctype || '' })
  }

  return (
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2" role="group" aria-label="Categories">
      {[{ value: '', label: 'All' }, ...tabs].map(({ value, label }) => (
        <button key={value || 'all'} type="button" aria-pressed={selected === value}
          className={cn(TAB, selected === value ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/80')}
          onClick={() => choose(value)}>{label}</button>
      ))}
    </div>
  )
}

export function categoryTabsFromRecords(
  records: Array<Record<string, unknown>>,
  groupField: string,
  labelsByID?: Map<string, string>,
): Array<{ value: string; label: string }> {
  const values = [...new Set(records
    .map((record) => record[groupField])
    .filter((value): value is string | number => typeof value === 'string' || typeof value === 'number')
    .map(String)
    .map((value) => value.trim())
    .filter(Boolean))]
  return values.map((value) => ({
    value,
    // Plain text fields are already their own labels. A caller that has a
    // declared lookup resource may provide labelsByID; never fetch one here.
    label: labelsByID?.get(value)?.trim() || (labelsByID ? '' : value),
  })).filter(({ label }) => label)
}

function inferGroupField(rows: Array<Record<string, unknown>>): string | undefined {
  const sample = rows[0]
  if (!sample) return undefined
  return Object.keys(sample).find((key) => !key.startsWith('_') && key !== 'name' && rows.some((row) => row[key] != null))
}
