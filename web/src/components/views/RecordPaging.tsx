import { Button } from '@/components/ui/button'
import { DesignIcon } from '@/components/ui/design-icon'
import { SelectField } from '@/components/ui/select-field'
import type { KeyboardEvent } from 'react'

// The list footer's paging and the "select all matching" band. Both read the server's total, so no
// list ever loads more than one page of rows. Counts use en-KE thousands, as the design writes them.

export const ROWS_PER_PAGE = [50, 100, 200] as const

const formatCount = (value: number) => value.toLocaleString('en-KE')

interface RecordPagingProps {
  page: number
  pageSize: number
  /** Rows the page actually shows; the last page may hold fewer than pageSize. */
  shown: number
  total: number
  onPage: (page: number) => void
  onPageSize: (pageSize: number) => void
}

// "51 to 100 of 12,480". Rows per page is hidden on phones; the page field jumps on Enter and clamps to the range.
export function RecordPaging({ page, pageSize, shown, total, onPage, onPageSize }: RecordPagingProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const first = (page - 1) * pageSize + 1
  const last = Math.min(first + shown - 1, total)
  const jump = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    const requested = Number.parseInt(event.currentTarget.value, 10)
    const target = Number.isNaN(requested) ? page : Math.min(totalPages, Math.max(1, requested))
    event.currentTarget.value = String(target)
    if (target !== page) onPage(target)
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-[13px]">
      <span className="tabular-nums text-ws-ink-2">{`${formatCount(first)} to ${formatCount(last)} of ${formatCount(total)}`}</span>
      <span className="flex-1" />
      <label className="flex items-center gap-1.5 text-ws-ink-3 @max-[760px]/ws:hidden">
        Rows
        <SelectField aria-label="Rows per page" variant="toolbar" value={String(pageSize)} onChange={(event) => onPageSize(Number(event.target.value))} className="h-8 w-[74px] min-w-0 touch:h-11">
          {ROWS_PER_PAGE.map((size) => <option key={size} value={size}>{size}</option>)}
        </SelectField>
      </label>
      {totalPages > 1 && (
        <nav aria-label="Records pagination" className="flex items-center gap-1">
          <Button type="button" variant="secondary" size="sm" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <DesignIcon name="chevronLeft" size={14} />
          </Button>
          <label className="flex items-center gap-1.5">
            <span className="sr-only">Page</span>
            {/* Keyed by page so the field shows the current page again after a jump or a Next/Previous press. */}
            <input key={page} defaultValue={page} inputMode="numeric" onKeyDown={jump} aria-label="Page number" className="h-8 w-16 touch:h-11 rounded-lg border border-ws-line-control bg-ws-paper px-2 text-center text-sm text-ws-ink" />
          </label>
          <span className="text-ws-ink-3">{`of ${formatCount(totalPages)}`}</span>
          <Button type="button" variant="secondary" size="sm" aria-label="Next page" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
            <span className="inline-flex rotate-180"><DesignIcon name="chevronLeft" size={14} /></span>
          </Button>
        </nav>
      )}
    </div>
  )
}

interface RecordSelectAllBarProps {
  pageCount: number
  total: number
  /** The record type's plural, lower-cased: "customers". */
  noun: string
  allMatching: boolean
  onSelectAll: () => void
  onClear: () => void
}

// Shown when every row on the page is selected and more records match. "Select all" selects the whole list.
export function RecordSelectAllBar({ pageCount, total, noun, allMatching, onSelectAll, onClear }: RecordSelectAllBarProps) {
  return (
    <div role="status" className="flex flex-wrap items-center justify-center gap-2 bg-ws-sel px-3.5 py-2 text-[13px]">
      <span>{allMatching ? `All ${formatCount(total)} ${noun} are selected.` : `All ${formatCount(pageCount)} on this page are selected.`}</span>
      <button
        type="button"
        onClick={allMatching ? onClear : onSelectAll}
        className="cursor-pointer border-0 bg-transparent p-0 font-bold text-ws-ink underline"
      >
        {allMatching ? 'Clear selection' : `Select all ${formatCount(total)} ${noun}`}
      </button>
    </div>
  )
}
