import { Checkbox } from '@/components/ui/checkbox'
import { TableCell, TableHead } from '@/components/ui/table'

interface ConfigurableTableGutterProps {
  header?: boolean
  rowLabel?: string
  onOpen?: () => void
  selected?: boolean
  onSelect?: (selected: boolean) => void
  allSelected?: boolean
  indeterminate?: boolean
  onSelectAll?: (selected: boolean) => void
  className?: string
}

/** Shared selection and open-record gutter for manifest-configured tables. */
export function ConfigurableTableGutter({
  header = false,
  rowLabel = 'record',
  onOpen,
  selected = false,
  onSelect,
  allSelected = false,
  indeterminate = false,
  onSelectAll,
  className = '',
}: ConfigurableTableGutterProps) {
  const hasSelection = Boolean(onSelect || onSelectAll)
  const expandedWidth = hasSelection ? 64 : 40
  const cellClassName = `sticky left-0 ${header ? 'top-0 z-20 border-b bg-muted' : 'z-10 border-b bg-background'} border-r border-border px-1 py-1 ${className}`

  if (header) {
    return (
      <TableHead scope="col" aria-label={hasSelection ? 'Select rows' : 'Open record'} className={cellClassName} style={{ width: expandedWidth, paddingInline: 4 }}>
        {onSelectAll && (
          <Checkbox
            aria-label="Select all rows on this page"
            checked={allSelected}
            indeterminate={indeterminate}
            onChange={(event) => onSelectAll(event.target.checked)}
            className="size-7 touch:size-12 place-items-center"
          />
        )}
      </TableHead>
    )
  }

  return (
    <TableCell className={`undakit-configurable-table-gutter ${cellClassName}`} style={{ width: expandedWidth, paddingInline: 4 }}>
      <div className="flex items-center justify-start gap-0.5">
        {onSelect && (
          <div className={`grid size-7 touch:size-12 shrink-0 place-items-center transition-opacity group-hover:opacity-100 group-focus:opacity-100 ${selected ? 'opacity-100' : 'opacity-40'}`} onClick={(event) => event.stopPropagation()}>
            <Checkbox aria-label={`Select ${rowLabel}`} checked={selected} onChange={(event) => onSelect(event.target.checked)} />
          </div>
        )}
        {onOpen && (
          <span className="undakit-configurable-table-open-slot w-0 shrink-0 overflow-hidden transition-[width] duration-150 group-hover:w-7 group-focus:w-7 group-focus-within:w-7 motion-reduce:transition-none">
            <button
              type="button"
              tabIndex={-1}
              className="grid size-7 shrink-0 translate-x-1 place-items-center rounded text-muted-foreground opacity-0 transition-[opacity,transform] duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus:translate-x-0 group-focus:opacity-100 group-focus-within:translate-x-0 group-focus-within:opacity-100 hover:bg-muted hover:text-foreground focus-visible:translate-x-0 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none"
              aria-label={`Open record ${rowLabel}`}
              onClick={(event) => { event.stopPropagation(); onOpen() }}
            >
              <svg className="size-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M4 14v6h6M4 20l9-9M20 10V4h-6M20 4l-9 9" stroke="currentColor" strokeWidth="3.25" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </span>
        )}
      </div>
    </TableCell>
  )
}
