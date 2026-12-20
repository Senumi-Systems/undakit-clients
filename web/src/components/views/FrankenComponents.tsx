import type { ViewComponentProps } from './registry'
import { Badge, Button, Card, CardTitle, Input } from './StudioPrimitives'
import { formatDisplayDate } from '@/lib/formatters'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ConfigurableTableGutter } from './ConfigurableTableGutter'

export function FrankenCard(props: ViewComponentProps) {
  return (
    <Card className="uk-card-body undakit-franken-card">
      {props.config.label && <CardTitle>{props.config.label}</CardTitle>}
      {props.children || <p className="uk-text-muted">Add content to this card.</p>}
    </Card>
  )
}

export function FrankenButton(props: ViewComponentProps) {
  return (
    <Button
      type="button"
      onClick={() => props.onAction('click', { component: props.config.id })}
    >
      {props.config.label || 'Button'}
    </Button>
  )
}

export function FrankenBadge(props: ViewComponentProps) {
  return <Badge>{props.config.label || 'Badge'}</Badge>
}

export function FrankenInput(props: ViewComponentProps) {
  const label = props.config.label || 'Input'
  return (
    <label className="uk-form-stacked uk-width-1-1">
      <span className="uk-form-label">{label}</span>
      <Input
        type="text"
        aria-label={label}
        onChange={(event) => props.onAction('change', { value: event.target.value })}
      />
    </label>
  )
}

export function FrankenTable(props: ViewComponentProps) {
  const rows = Array.isArray(props.data?.data) ? props.data.data : []
  const columns = props.config.desktop_columns || Object.keys(rows[0] || {}).filter((key) => !key.startsWith('_'))
  const mobileColumns = props.config.mobile_columns || columns.slice(0, 3)

  return (
    <div className="uk-overflow-auto">
      {props.config.label && <h3 className="uk-card-title !mb-2">{props.config.label}</h3>}
      <Table className="undakit-franken-table hidden sm:table">
        <caption className="text-muted-foreground">{props.config.label || 'Records'}</caption>
        <TableHeader>
            <TableRow><ConfigurableTableGutter header />{columns.map((column) => <TableHead scope="col" key={column}>{column.replace(/_/g, ' ')}</TableHead>)}</TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row: Record<string, unknown>, index: number) => (
            <TableRow
              key={String(row.name || index)}
              tabIndex={0}
              className="group cursor-pointer hover:bg-muted/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
              onClick={() => props.onAction('select', { name: row.name, row })}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); props.onAction('select', { name: row.name, row }) }
              }}
            >
              <ConfigurableTableGutter rowLabel={String(row.name || 'record')} onOpen={() => props.onAction('select', { name: row.name, row })} />
              {columns.map((column) => <TableCell key={column}>{formatCell(row[column], column)}</TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="space-y-2 sm:hidden" aria-label={`${props.config.label || 'Records'} list`}>
        {rows.map((row: Record<string, unknown>, index: number) => (
          <button key={String(row.name || index)} type="button" className="block w-full rounded-lg border border-border bg-background px-3 py-2.5 text-left transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" onClick={() => props.onAction('select', { name: row.name, row })}>
            <div className="flex items-start justify-between gap-3">
              <strong className="min-w-0 truncate text-sm">{row[mobileColumns[0]] != null ? String(row[mobileColumns[0]]) : 'Unnamed record'}</strong>
              {row.status != null && <span className="undakit-status undakit-status-active shrink-0">{String(row.status)}</span>}
            </div>
            <dl className="mt-3 grid gap-x-4 gap-y-2 text-xs">
              {mobileColumns.slice(1).map((column) => (
                <div key={column} className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-2">
                  <dt className="capitalize text-muted-foreground">{column.replace(/_/g, ' ')}</dt>
                  <dd className="min-w-0 truncate">{row[column] != null && row[column] !== '' ? formatCell(row[column], column) : '—'}</dd>
                </div>
              ))}
            </dl>
          </button>
        ))}
      </div>
    </div>
  )
}

function formatCell(value: unknown, column: string) {
  if (value == null) return '—'
  if (column === 'status') return <span className={`undakit-status undakit-status-${String(value).toLowerCase()}`}>{String(value)}</span>
  const formattedDate = formatDisplayDate(value, column)
  if (formattedDate) return formattedDate
  return String(value)
}
