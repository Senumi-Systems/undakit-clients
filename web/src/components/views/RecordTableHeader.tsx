import { Checkbox } from '@/components/ui/checkbox'
import { DesignIcon } from '@/components/ui/design-icon'
import type { Field } from '@/types/undakit'
import { sortIndicator, type SortLevel } from './record-sort'

const NUMERIC_TYPES = ['Currency', 'Int', 'Float', 'Percent']

export interface RecordTableHeaderProps {
  columns: readonly string[]
  fieldByName: ReadonlyMap<string, Field>
  labelOf: (column: string) => string
  headerId: (column: string) => string
  sortLevels: readonly SortLevel[]
  allSelected: boolean
  someSelected: boolean
  onSelectAll: (checked: boolean) => void
  // Enter sorts by the column; Shift+Enter (or Shift-click) adds it as a sort level.
  onSort: (column: string, additive: boolean) => void
}

// Column headers of the record table: select-all, one sortable header per column, sort arrows with level numbers.
export function RecordTableHeader({ columns, fieldByName, labelOf, headerId, sortLevels, allSelected, someSelected, onSelectAll, onSort }: RecordTableHeaderProps) {
  return (
    <thead>
      <tr className="h-[38px]">
        <th scope="col" className="sticky top-0 w-16 border-b border-ws-line bg-ws-surface-2 pl-3 pr-0 text-left align-middle">
          <Checkbox aria-label="Select all rows on this page" className="align-middle" checked={allSelected} indeterminate={someSelected} onChange={(event) => onSelectAll(event.target.checked)} size="md" />
        </th>
        {columns.map((col) => {
          const field = fieldByName.get(col)
          const numeric = NUMERIC_TYPES.includes(field?.fieldtype || '')
          const label = labelOf(col)
          const indicator = sortIndicator(sortLevels, col)
          return <th key={col} id={headerId(col)} scope="col" aria-sort={indicator ? (indicator.dir === 'asc' ? 'ascending' : 'descending') : undefined} className={`sticky top-0 min-w-32 border-b border-ws-line bg-ws-surface-2 px-[var(--ws-cell-px)] text-xs font-semibold whitespace-nowrap text-ws-ink-3 ${numeric ? 'text-right' : 'text-left'}`}>
            <span tabIndex={0} className={`inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1 rounded-sm ${numeric ? 'justify-end' : ''}`}
              onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); onSort(col, event.shiftKey) } }}
              onClick={(event) => onSort(col, event.shiftKey)}>
              {field?.read_only && !field.computed && <span title="Read-only" className="grid shrink-0"><DesignIcon name="lock" size={14} /></span>}
              <span className="truncate" title={label}>{label}</span>
              {indicator && <span aria-hidden="true" className="shrink-0 text-[11px] text-ws-ink tabular-nums">{`${indicator.dir === 'asc' ? '↑' : '↓'}${sortLevels.length > 1 ? indicator.level : ''}`}</span>}
              {field?.computed && <span title={field.computed} className="grid shrink-0"><DesignIcon name="fx" size={11} /></span>}
            </span>
          </th>
        })}
        <th scope="col" aria-hidden="true" className="sticky top-0 w-[132px] border-b border-ws-line bg-ws-surface-2" />
      </tr>
    </thead>
  )
}
