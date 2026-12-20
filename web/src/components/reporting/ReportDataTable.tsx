import { Card, CardContent, CardHeader, CardTitle } from '@/components/views/StudioPrimitives'
import { formatCurrency, useSiteSettings } from '@/lib/site-settings'
import { formatDisplayDate, formatDisplayNumber } from '@/lib/formatters'
import { formatQueryValue, type ValueFormat } from '@/lib/query-values'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

function display(value: unknown, field: string, format?: ValueFormat, currency = 'KES', precision?: number | null) {
  if (value === null || value === undefined || value === '') return '—'
  if (/date|time|created|updated/i.test(field)) {
    const date = formatDisplayDate(value, field)
    if (date) return date
  }
  if (typeof value !== 'number') return formatQueryValue(field, value, { currency, precision, format })
  if (format === 'currency') return formatCurrency(value, currency)
  return formatDisplayNumber(value, { maximumFractionDigits: 1 })
}

export function ReportDataTable({ title, rows, columns }: { title: string; rows: Array<Record<string, unknown>>; columns: Array<{ field: string; label: string; format?: ValueFormat }> }) {
  const { data: settings } = useSiteSettings()
  const currency = settings?.currency || 'KES'
  const precision = settings?.currency_precision
  return <Card><CardHeader><CardTitle className="text-sm font-medium">{title}</CardTitle></CardHeader><CardContent className="p-0">
    <div className="hidden sm:block"><Table aria-label={title}><TableHeader><TableRow>{columns.map((column) => <TableHead key={column.field} scope="col" className="text-xs uppercase tracking-wide">{column.label}</TableHead>)}</TableRow></TableHeader><TableBody>{rows.map((row, index) => <TableRow key={String(row[columns[0]?.field] ?? index)}>{columns.map((column) => <TableCell key={column.field}>{display(row[column.field], column.field, column.format, currency, precision)}</TableCell>)}</TableRow>)}</TableBody></Table></div>
    <div className="space-y-2 p-3 sm:hidden" aria-label={`${title} records`}>
      {rows.map((row, index) => <article key={String(row[columns[0]?.field] ?? index)} className="rounded-lg border bg-card px-3 py-3">
        <dl className="space-y-2">
          {columns.map((column, columnIndex) => <div key={column.field} className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-3 text-sm">
            <dt className={columnIndex === 0 ? 'font-medium text-foreground' : 'text-muted-foreground'}>{column.label}</dt>
            <dd className="min-w-0 break-words text-right text-foreground">{display(row[column.field], column.field, column.format, currency, precision)}</dd>
          </div>)}
        </dl>
      </article>)}
    </div>
  </CardContent></Card>
}
