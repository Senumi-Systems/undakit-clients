import { useMemo } from 'react'
import type { ApplicationCatalog, ApplicationCatalogQuery } from '@/generated/engine-v2'
import { displayValue, humanize, queryColumns } from '@/lib/published-form'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { usePublishedQuery, rowSchema, schemaDocument } from './PublishedRecords'

type Row = Record<string, unknown>

/** Rows of one query that is keyed by the record (its only required input is the record's key). */
function RecordRead({ catalog, query, input, currency }: { catalog: ApplicationCatalog; query: ApplicationCatalogQuery; input: Row; currency: string }) {
  const result = usePublishedQuery(catalog, query, input, '')
  const data = result.data?.data
  const rows = useMemo<Row[]>(() => Array.isArray(data) ? (data as unknown[]).filter((row): row is Row => typeof row === 'object' && row !== null && !Array.isArray(row)) : [], [data])
  const columns = useMemo(() => queryColumns(query.allowed_fields, rowSchema(schemaDocument(catalog, query.output_schema)), rows[0]).filter((field) => field.fieldname !== 'name'), [catalog, query, rows])
  const title = query.presentation?.title || humanize(query.name)
  return (
    <section className="space-y-2" aria-label={title}>
      <h2 className="text-sm font-semibold">{title}</h2>
      {result.isLoading && <p className="text-sm text-muted-foreground" role="status">Loading {title.toLowerCase()}…</p>}
      {result.isError && <p className="text-sm text-destructive" role="alert">{title} could not be loaded.</p>}
      {!result.isLoading && !result.isError && rows.length === 0 && <p className="text-sm text-muted-foreground">No {title.toLowerCase()} recorded.</p>}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>{columns.map((field) => <TableHead key={field.fieldname}>{field.label}</TableHead>)}</TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => (
                <TableRow key={String(row.name ?? index)}>
                  {columns.map((field) => <TableCell key={field.fieldname} className="tabular-nums">{displayValue(field, row[field.fieldname], currency)}</TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  )
}

/** One section per query the viewer can read that is keyed by this record. */
export function RecordReads({ catalog, queries, inputName, recordKey, currency }: {
  catalog: ApplicationCatalog
  queries: ApplicationCatalogQuery[]
  inputName: string
  recordKey: string
  currency: string
}) {
  const input = useMemo(() => ({ [inputName]: recordKey }), [inputName, recordKey])
  if (queries.length === 0) return null
  return (
    <div className="mt-6 space-y-6">
      {queries.map((query) => <RecordRead key={query.name} catalog={catalog} query={query} input={input} currency={currency} />)}
    </div>
  )
}
