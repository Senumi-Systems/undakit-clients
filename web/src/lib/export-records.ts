import { fetchList } from '@/lib/api/resources'
import { mappableFields } from '@/lib/api/csv-import'
import type { DocType, Field } from '@/types/undakit'
import type { ServerFilter } from '@/lib/list-filters'

/** Records per request. The Engine caps a list page at 500 by default. */
const PAGE = 500

/** Creation-date bounds for an export. Empty means no bound. `to` includes that whole day. */
export function exportDateFilters(from: string, to: string): ServerFilter[] {
  const filters: ServerFilter[] = []
  if (from) filters.push(['creation', '>=', from])
  if (to) filters.push(['creation', '<', nextDay(to)])
  return filters
}

function nextDay(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

/** Labels of the child tables in these DocTypes. Their rows are not in the export, so the summary must name them. */
// TODO(design-data): child-table rows need an export endpoint; the list API returns parent rows only.
export function excludedChildTables(doctypes: DocType[]): string[] {
  return doctypes.flatMap((dt) => dt.fields.filter((f) => f.fieldtype === 'Table').map((f) => f.label || f.fieldname))
}

/** CSV text for one table: a header row of field labels, then one row per record. Child tables are not included. */
export function recordsToCsv(fields: Field[], rows: Record<string, unknown>[]): string {
  const columns = mappableFields(fields).filter((f) => f.fieldtype !== 'Table')
  const cell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`
  const header = columns.map((f) => cell(f.label || f.fieldname))
  const body = rows.map((row) => columns.map((f) => cell(row[f.fieldname])))
  return [header, ...body].map((line) => line.join(',')).join('\r\n')
}

/** Every record of a table that matches the filters, read page by page. */
export async function fetchAllRecords(doctype: string, filters: ServerFilter[]): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = []
  const serverFilters = filters.length ? JSON.stringify(filters) : undefined
  for (let offset = 0; ; offset += PAGE) {
    const page = await fetchList(doctype, { limit: PAGE, offset, filters: serverFilters, order_by: 'creation asc' })
    rows.push(...page.data)
    if (page.data.length < PAGE || rows.length >= page.meta.total) return rows
  }
}

/** Starts a browser download of one CSV file. */
export function downloadCsv(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
