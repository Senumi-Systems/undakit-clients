import { EmptyState } from '@/components/ui/empty-state'
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  useReactTable,
  getCoreRowModel,
  createColumnHelper,
  flexRender,
  type SortingState,
} from '@tanstack/react-table'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { format } from 'date-fns'
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown, FileX, AlertCircle } from 'lucide-react'
import type { Field, Document } from '@/types/undakit'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { formatDecimal, isFractionalDecimal } from '@/lib/query-values'
import { fetchUserDirectoryByNames, type UserDirectoryEntry } from '@/lib/api/system'
import { getSitePrefix } from '@/lib/basepath'
import { recordCurrencyCode, useCurrencyCodes } from '@/lib/record-currency'

interface DataTableProps {
  columns: Field[]
  data: Document[]
  total: number
  page: number
  totalPages: number
  sorting: { field: string; order: string } | null
  onSortingChange: (sorting: { field: string; order: string } | null) => void
  onPageChange: (page: number) => void
  onRowClick: (doc: Document) => void
  isEmpty: boolean
  hasFilters?: boolean
  isFetching: boolean
  isError: boolean
  onRetry: () => void
  emptyTitle?: string
  emptyDescription?: string
  filteredEmptyTitle?: string
  filteredEmptyDescription?: string
  sortable?: boolean
}

function openOnKey(event: React.KeyboardEvent, open: () => void) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    open()
  }
}

const columnHelper = createColumnHelper<Document>()

export function resolveUserDirectoryLabel(value: string, users: readonly UserDirectoryEntry[]): string {
  const user = users.find((candidate) => candidate.name === value)
  return user ? (user.full_name || user.email || user.name) : 'Workspace user unavailable'
}

function renderCellValue(value: any, field: Field, currency = 'KES', userLabels?: ReadonlyMap<string, string>, precision?: number | null): React.ReactNode {
  if (value == null || value === '') return <span className="text-muted-foreground">—</span>

  switch (field.fieldtype) {
    case 'Check':
      return value ? '✓' : '✗'
    case 'Date':
      try { return format(new Date(value), 'MMM d, yyyy') } catch { return String(value) }
    case 'Datetime':
      try { return format(new Date(value), 'MMM d, yyyy HH:mm') } catch { return String(value) }
    case 'Select':
      return <Badge variant="secondary">{String(value)}</Badge>
    case 'Currency':
      return formatCurrency(value, currency, resolvePrecision(field.precision, precision))
    case 'Percent':
      return `${Number(value)}%`
    case 'Int':
      return Number(value).toLocaleString()
    case 'Float':
      return isFractionalDecimal(value) ? formatDecimal(value) : Number(value).toFixed(2)
    case 'Link':
      return <span className="text-brand underline">{String(value)}</span>
    case 'User':
      return userLabels?.get(String(value)) || 'Loading user…'
    default:
      return String(value).length > 80 ? String(value).slice(0, 80) + '…' : String(value)
  }
}

export function DataTable({
  columns,
  data,
  total,
  page,
  totalPages,
  sorting,
  onSortingChange,
  onPageChange,
  onRowClick,
  isEmpty,
  hasFilters = false,
  isFetching,
  isError,
  onRetry,
  emptyTitle = 'No records found',
  emptyDescription = 'Create your first document to get started.',
  filteredEmptyTitle = 'No matching records',
  filteredEmptyDescription = 'Try clearing filters or broadening the search.',
  sortable = true,
}: DataTableProps) {
  const { data: settings } = useSiteSettings()
  const currency = settings?.currency || 'KES'
  const currencyPrecision = settings?.currency_precision
  const userValues = useMemo(() => {
    const fields = columns.filter((field) => field.fieldtype === 'User').map((field) => field.fieldname)
    return [...new Set(data.flatMap((row) => fields.map((field) => String(row[field] ?? '')).filter(Boolean)))].slice(0, 100)
  }, [columns, data])
  const userQuery = useQuery({
    queryKey: ['user-directory', getSitePrefix(), 'names', userValues],
    queryFn: () => fetchUserDirectoryByNames(userValues),
    enabled: userValues.length > 0,
    staleTime: 60_000,
    retry: false,
  })
  const userLabels = useMemo(() => new Map(userValues.map((name) => {
    const user = userQuery.data?.find((candidate) => candidate.name === name)
    return [name, user ? resolveUserDirectoryLabel(name, [user]) : userQuery.isPending ? 'Loading user…' : 'Workspace user unavailable']
  })), [userValues, userQuery.data, userQuery.isPending])
  // The record name column is always first; a field of the same name (or a repeat) would give two columns one key.
  const dataColumns = useMemo(
    () => columns.filter((field, index) => field.fieldname !== 'name' && columns.findIndex((other) => other.fieldname === field.fieldname) === index),
    [columns],
  )
  const showsOwnCurrency = columns.some((field) => field.fieldtype === 'Currency') && data.some((row) => row.currency)
  const currencyCodes = useCurrencyCodes(showsOwnCurrency)
  const tableColumns = useMemo(
    () => [
      columnHelper.accessor('name', {
        header: 'Name',
        cell: (info) => <span className="font-mono text-xs">{info.getValue()}</span>,
      }),
      ...dataColumns.map((field) =>
        columnHelper.accessor(field.fieldname, {
          header: field.label,
          cell: (info) => renderCellValue(info.getValue(), field, field.fieldtype === 'Currency' ? recordCurrencyCode(field.fieldname, info.row.original, currencyCodes, currency) : currency, userLabels, currencyPrecision),
        }),
      ),
    ],
    [dataColumns, currency, currencyCodes, currencyPrecision, userLabels],
  )

  const tableSorting: SortingState = sorting
    ? [{ id: sorting.field, desc: sorting.order === 'DESC' }]
    : []

  const table = useReactTable({
    data,
    columns: tableColumns,
    state: { sorting: tableSorting },
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
  })

  const handleSort = (fieldname: string) => {
    if (fieldname === 'name') {
      if (sorting?.field === 'name') {
        onSortingChange(
          sorting.order === 'ASC' ? { field: 'name', order: 'DESC' } : null,
        )
      } else {
        onSortingChange({ field: 'name', order: 'ASC' })
      }
    } else {
      const field = columns.find((f) => f.fieldname === fieldname)
      if (!field) return
      if (sorting?.field === fieldname) {
        onSortingChange(
          sorting.order === 'ASC' ? { field: fieldname, order: 'DESC' } : null,
        )
      } else {
        onSortingChange({ field: fieldname, order: 'ASC' })
      }
    }
  }

  	// Error state — must be checked before empty to avoid masking errors.
  	if (isError && !isFetching) {
  		return (
  			<div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-16 px-4">
  				<AlertCircle className="h-12 w-12 text-destructive" />
  				<h3 className="mt-4 text-lg font-medium text-center">Failed to load data</h3>
  				<p className="mt-1 text-sm text-muted-foreground text-center">There was an error fetching the list.</p>
  				<Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
  					Retry
  				</Button>
  			</div>
  		)
  	}

  	// Empty state.
  	if (isEmpty && !isFetching) {
  		return (
  			<div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-16 px-4">
  				<FileX className="h-12 w-12 text-muted-foreground" />
  				<h3 className="mt-4 text-lg font-medium text-center">
  					{hasFilters ? filteredEmptyTitle : emptyTitle}
  				</h3>
  				<p className="mt-1 text-sm text-muted-foreground text-center">
  					{hasFilters ? filteredEmptyDescription : emptyDescription}
  				</p>
  			</div>
  		)
  	}

  	// Data displaying — table on desktop, cards on mobile.
  	return (
    <div className="space-y-4">
      <div className="rounded-md border">
        {/* Desktop: standard table */}
        <div className="hidden md:block">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const sorted = sorting?.field === header.column.id ? sorting.order : null
                    const content = (
                      <>
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {sorted === 'ASC' && <ChevronUp className="h-3 w-3" aria-hidden="true" />}
                        {sorted === 'DESC' && <ChevronDown className="h-3 w-3" aria-hidden="true" />}
                      </>
                    )
                    return (
                      <TableHead
                        key={header.id}
                        aria-sort={sortable ? (sorted === 'ASC' ? 'ascending' : sorted === 'DESC' ? 'descending' : 'none') : undefined}
                      >
                        {sortable ? (
                          <button type="button" className="-mx-1 flex items-center gap-1 rounded px-1 font-[inherit] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => handleSort(header.column.id)}>
                            {content}
                          </button>
                        ) : <div className="flex items-center gap-1">{content}</div>}
                      </TableHead>
                    )
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {isFetching && data.length === 0 ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    {tableColumns.map((_, j) => (
                      <TableCell key={j}>
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={tableColumns.length}>
                    <EmptyState framed={false} title="No results." />
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    tabIndex={0}
                    aria-label={`Open ${String(row.original.name ?? '')}`.trim()}
                    className="cursor-pointer hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    onClick={() => onRowClick(row.original)}
                    onKeyDown={(event) => openOnKey(event, () => onRowClick(row.original))}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Mobile: stacked card layout */}
        <div className="md:hidden divide-y">
          {isFetching && data.length === 0 ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="p-4 space-y-3">
                {tableColumns.map((_, j) => (
                  <Skeleton key={j} className="h-4 w-full" />
                ))}
              </div>
            ))
          ) : table.getRowModel().rows.length === 0 ? (
            <EmptyState framed={false} title="No results." />
          ) : (
            table.getRowModel().rows.map((row) => (
              <div
                key={row.id}
                role="button"
                tabIndex={0}
                className="p-4 cursor-pointer active:bg-muted/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none"
                onClick={() => onRowClick(row.original)}
                onKeyDown={(event) => openOnKey(event, () => onRowClick(row.original))}
              >
                {row.getVisibleCells().map((cell, idx) => {
                  const header = cell.column.columnDef.header
                  const label = typeof header === 'string' ? header : ''
                  return (
                    <div key={cell.id} className="flex justify-between items-start py-1 gap-3">
                      <span className="text-xs font-medium text-muted-foreground shrink-0">{label}</span>
                      <span className={`text-sm text-left ${idx === 0 ? 'font-medium' : ''}`}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </span>
                    </div>
                  )
                })}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground hidden sm:block">
            Showing {page * (data.length > 0 ? 50 : 0) + 1}–{Math.min((page + 1) * 50, total)} of {total}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(page - 1)}
              disabled={page === 0}
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline ml-1">Previous</span>
            </Button>
            <span className="text-sm text-muted-foreground whitespace-nowrap">
              {page + 1}/{totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages - 1}
            >
              <span className="hidden sm:inline mr-1">Next</span>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
