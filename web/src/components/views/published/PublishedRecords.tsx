import { useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { ApplicationCatalog, ApplicationCatalogQuery } from '@/generated/engine-v2'
import { api } from '@/lib/api/client'
import { displayValue, formToInput, queryColumns, schemaToFields } from '@/lib/published-form'
import { inputFieldsFor } from '@/lib/published-queries'
import { QueryUnavailable } from '@/components/reporting/QueryUnavailable'
import { defaultQueryName, missingRequiredInputs, recordHeaderInput, recordInputName, recordReads } from './query-defaults'
import { RecordReads } from './RecordReads'
import { FieldRenderer } from '@/components/forms/FieldRenderer'
import { DataTable } from '@/components/tables/DataTable'
import { Button } from '@/components/ui/button'
import type { Document, Field } from '@/types/undakit'
import { cn } from '@/lib/utils'
import { openPrintTableWindow } from '@/lib/print-table'
import { useSiteSettings } from '@/lib/site-settings'

type Row = Record<string, unknown>

export function schemaDocument(catalog: ApplicationCatalog, ref: { id: string; version: number }): unknown {
  return catalog.schemas.find((item) => item.ref.id === ref.id && item.ref.version === ref.version)?.schema
}

// A query's output schema may describe the row directly or wrap rows in `data`.
export function rowSchema(output: unknown): unknown {
  if (!output || typeof output !== 'object') return undefined
  const schema = output as { type?: string; items?: unknown; properties?: Record<string, { items?: unknown }> }
  if (schema.type === 'array') return schema.items
  if (schema.properties?.data?.items) return schema.properties.data.items
  return output
}

export function rowKey(row: Row, query: ApplicationCatalogQuery): string {
  const candidates = [query.reference_lookup?.value_field, 'name', 'id', ...query.allowed_fields.filter((field) => /(_id|_number|_ref)$/.test(field)), query.allowed_fields[0]]
  for (const candidate of candidates) {
    const value = candidate ? row[candidate] : undefined
    if (typeof value === 'string' && value) return value
    if (typeof value === 'number') return String(value)
  }
  return ''
}

function keyField(row: Row | undefined, query: ApplicationCatalogQuery): string | undefined {
  if (!row) return undefined
  const key = rowKey(row, query)
  return Object.keys(row).find((field) => row[field] === key)
}

function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])
  return debounced
}

export function usePublishedQuery(catalog: ApplicationCatalog, query: ApplicationCatalogQuery | undefined, input: Row, cursor: string, ready = true) {
  return useQuery({
    queryKey: ['published-query', catalog.business_scope, catalog.revision, query?.owner_module_id, query?.name, input, cursor],
    queryFn: ({ signal }) => api.forBusinessScope(catalog.business_scope).executePublishedQuery(query!, input, cursor, query!.page_limit, signal),
    enabled: Boolean(query) && ready,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

export function PublishedRecords({ catalog, queries, onOpen, emptyAction, recordType = '' }: {
  catalog: ApplicationCatalog
  queries: ApplicationCatalogQuery[]
  onOpen: (key: string) => void
  emptyAction?: string
  /** Record type of the page; picks which list tab opens first. */
  recordType?: string
}) {
  const [selectedName, setSelectedName] = useState('')
  const defaultName = useMemo(() => defaultQueryName(catalog, queries, recordType), [catalog, queries, recordType])
  const query = queries.find((entry) => entry.name === (selectedName || defaultName)) ?? queries[0]
  const filterFields = useMemo(() => query ? schemaToFields(schemaDocument(catalog, query.input_schema)).filter((field) => field.fieldtype !== 'Table' && field.fieldtype !== 'JSON') : [], [catalog, query])
  const [filters, setFilters] = useState<Row>({})
  const debouncedFilters = useDebounced(filters)
  const input = useMemo(() => formToInput(filterFields, debouncedFilters), [filterFields, debouncedFilters])
  const [cursors, setCursors] = useState<string[]>([''])
  const page = cursors.length
  const missing = useMemo(() => query ? missingRequiredInputs(inputFieldsFor(catalog, query), input) : [], [catalog, query, input])
  const result = usePublishedQuery(catalog, query, input, cursors[page - 1], missing.length === 0)

  useEffect(() => { setCursors(['']) }, [selectedName, input])

  const rows = useMemo<Row[]>(() => Array.isArray(result.data?.data) ? (result.data.data as unknown[]).filter((row): row is Row => typeof row === 'object' && row !== null && !Array.isArray(row)) : [], [result.data?.data])
  const columns = useMemo<Field[]>(() => {
    if (!query) return []
    const hidden = keyField(rows[0], query)
    return queryColumns(query.allowed_fields, rowSchema(schemaDocument(catalog, query.output_schema)), rows[0]).filter((field) => field.fieldname !== hidden)
  }, [catalog, query, rows])
  const documents = useMemo(() => rows.map((row) => ({ ...row, name: query ? rowKey(row, query) : '' }) as Document), [rows, query])
  const siteSettings = useSiteSettings()
  const hasFilters = Object.values(debouncedFilters).some((value) => value !== '' && value != null)
  const [exportingPdf, setExportingPdf] = useState(false)
  const [exportError, setExportError] = useState('')

  const exportFilteredPdf = async () => {
    if (!query || missing.length > 0 || exportingPdf) return
    const printWindow = openPrintTableWindow()
    if (!printWindow) {
      setExportError('Allow pop-ups to open the PDF print view, then try again.')
      return
    }
    setExportingPdf(true)
    setExportError('')
    try {
      const allRows: Row[] = []
      let cursor = ''
      let asOf = result.data?.as_of ?? ''
      for (let pageNumber = 0; pageNumber < 100; pageNumber += 1) {
        const response = await api.forBusinessScope(catalog.business_scope).executePublishedQuery(query, input, cursor, query.page_limit)
        const pageRows = Array.isArray(response.data) ? response.data.filter((row): row is Row => typeof row === 'object' && row !== null && !Array.isArray(row)) : []
        if (allRows.length + pageRows.length > 2000) throw new Error('This filtered list has more than 2,000 rows. Narrow the filters before exporting the PDF.')
        allRows.push(...pageRows)
        asOf ||= response.as_of
        const nextCursor = response.next_cursor
        if (!nextCursor) break
        if (nextCursor === cursor || pageNumber === 99) throw new Error('This filtered list is too large to print. Narrow the filters before exporting the PDF.')
        cursor = nextCursor
      }
      const activeFilterText = filterFields
        .filter((field) => debouncedFilters[field.fieldname] !== '' && debouncedFilters[field.fieldname] != null)
        .map((field) => `${field.label || field.fieldname}: ${String(debouncedFilters[field.fieldname])}`)
        .join(' · ')
      const subtitle = [activeFilterText || 'All records', asOf ? `Data as of ${asOf}` : ''].filter(Boolean).join(' · ')
      const printableColumns = [{ fieldname: 'name', label: 'Record' }, ...columns]
      printWindow.render({
        title: query.presentation.title || query.name,
        subtitle,
        columns: printableColumns.map((field) => field.label || field.fieldname),
        rows: allRows.map((row) => [rowKey(row, query), ...columns.map((field) => displayValue(field, row[field.fieldname], siteSettings.data?.currency || 'KES'))]),
      })
    } catch (cause) {
      printWindow.close()
      setExportError(cause instanceof Error ? cause.message : 'The filtered records could not be prepared for PDF.')
    } finally {
      setExportingPdf(false)
    }
  }

  if (!query) return <p className="text-sm text-muted-foreground">This module does not publish a list you can view.</p>

  return (
    <div className="space-y-4">
      {queries.length > 1 && (
        <div className="inline-flex flex-wrap gap-1 rounded-lg border bg-muted/30 p-1" role="tablist" aria-label="Lists">
          {queries.map((entry) => (
            <button
              key={entry.name}
              type="button"
              role="tab"
              aria-selected={entry.name === query.name}
              onClick={() => { setSelectedName(entry.name); setFilters({}) }}
              className={cn('rounded-md px-3 py-1.5 text-sm transition-colors', entry.name === query.name ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}
            >
              {entry.presentation.title || entry.name}
            </button>
          ))}
        </div>
      )}
      {filterFields.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Filters">
          {filterFields.map((field) => (
            <FieldRenderer key={field.fieldname} field={{ ...field, reqd: false }} value={filters[field.fieldname]} onChange={(name, value) => setFilters((current) => ({ ...current, [name]: value }))} disabled={false} compact formData={filters} />
          ))}
        </div>
      )}
      {missing.length > 0 && <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground" role="status">Enter {missing.join(', ')} above to load this list.</p>}
      {missing.length === 0 && result.isError && !result.isFetching && <QueryUnavailable hasInputs={filterFields.length > 0} onRetry={() => void result.refetch()} />}
      {missing.length === 0 && !result.isError && rows.length > 0 && <div className="flex flex-wrap items-center justify-end gap-2"><Button type="button" variant="secondary" disabled={exportingPdf || result.isFetching} onClick={() => { void exportFilteredPdf() }}>{exportingPdf ? 'Preparing PDF…' : 'Export filtered PDF'}</Button></div>}
      {exportError && <p className="text-sm text-destructive" role="alert">{exportError}</p>}
      {missing.length === 0 && !result.isError && <DataTable
        columns={columns}
        data={documents}
        total={rows.length}
        page={page}
        totalPages={page + (result.data?.next_cursor ? 1 : 0)}
        sorting={null}
        sortable={false}
        onSortingChange={() => undefined}
        onPageChange={(next) => setCursors((current) => next > current.length && result.data?.next_cursor ? [...current, result.data.next_cursor] : current.slice(0, Math.max(1, next)))}
        onRowClick={(doc) => doc.name && onOpen(String(doc.name))}
        isEmpty={!result.isFetching && rows.length === 0}
        hasFilters={hasFilters}
        isFetching={result.isFetching}
        isError={false}
        onRetry={() => void result.refetch()}
        emptyTitle="No records yet"
        emptyDescription={emptyAction ? `Use “${emptyAction}” to add the first one.` : 'Records appear here once the module records them.'}
      />}
    </div>
  )
}

// The record is read from the same list its row was opened from: the one named after the page's
// record type, never merely the first published query (which may list another record type or
// need an input a detail page cannot supply).
export function PublishedRecordDetail({ catalog, queries, recordKey, currency, recordType = '' }: {
  catalog: ApplicationCatalog
  queries: ApplicationCatalogQuery[]
  recordKey: string
  currency: string
  recordType?: string
}) {
  const defaultName = useMemo(() => defaultQueryName(catalog, queries, recordType), [catalog, queries, recordType])
  const query = queries.find((entry) => entry.name === defaultName) ?? queries[0]
  const needsInput = useMemo(() => (query ? missingRequiredInputs(inputFieldsFor(catalog, query), {}).length > 0 : false), [catalog, query])
  // A list that can be asked for one record by name returns it even when it is not on the first page.
  const headerInput = useMemo(() => (query ? recordHeaderInput(catalog, query, recordKey) : {}), [catalog, query, recordKey])
  const reads = useMemo(() => recordReads(catalog, queries, recordType, query?.name), [catalog, queries, recordType, query?.name])
  const result = usePublishedQuery(catalog, query, headerInput, '', !needsInput)
  const rows = Array.isArray(result.data?.data) ? (result.data.data as Row[]) : []
  const row = query ? rows.find((candidate) => rowKey(candidate, query) === recordKey) : undefined
  const hidden = query ? keyField(row, query) : undefined
  const columns = query ? queryColumns(query.allowed_fields, rowSchema(schemaDocument(catalog, query.output_schema)), row).filter((field) => field.fieldname !== hidden) : []

  if (result.isLoading) return <p className="text-sm text-muted-foreground" role="status">Loading record…</p>
  if (result.isError) return <p className="text-sm text-destructive" role="alert">This record could not be loaded.</p>
  if (!row) return <p className="text-sm text-muted-foreground">{recordKey} is not in the records this module shares with you.</p>
  return (
    <>
      <dl className="grid gap-x-8 gap-y-4 rounded-xl border p-5 sm:grid-cols-2">
        {columns.map((field) => (
          <div key={field.fieldname} className="min-w-0 space-y-1">
            <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{field.label}</dt>
            <dd className="truncate text-sm tabular-nums">{displayValue(field, row[field.fieldname], currency)}</dd>
          </div>
        ))}
      </dl>
      <RecordReads catalog={catalog} queries={reads} inputName={recordInputName(recordType)} recordKey={recordKey} currency={currency} />
    </>
  )
}
