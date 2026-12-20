import { useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { Field } from '@/components/ui/field'
import { SegmentedControl } from '@/components/ui/segmented'
import { doctypesQueryKey, fetchDoctypes } from '@/lib/api/system'
import { fetchList } from '@/lib/api/resources'
import { isOwnerControlledDocType } from '@/components/views/owned-module-policy'
import { downloadCsv, excludedChildTables, exportDateFilters, fetchAllRecords, recordsToCsv } from '@/lib/export-records'

// CSV is the one format the Engine and Studio can produce today.
const EXPORT_FORMATS = [{ value: 'csv', label: 'CSV' }] as const

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
const shortDate = (iso: string) => format(parseISO(iso), 'd MMM yyyy')

// The Engine has no export job, so the file is built here from the list API and downloaded.
// TODO(design-data): Excel and PDF exports, recent exports, and emailing large exports need Engine support; none exists.
export default function AdminExportPage() {
  const [selected, setSelected] = useState<string[]>([])
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const { data: doctypes = [] } = useQuery({ queryKey: doctypesQueryKey(), queryFn: fetchDoctypes, staleTime: 5 * 60_000 })
  // Child tables are exported with their parent's rows only; owner-controlled DocTypes are not reachable through the generic list API.
  const tables = useMemo(() => doctypes.filter((d) => !d.is_child_table && !isOwnerControlledDocType(d)), [doctypes])
  const byName = useMemo(() => new Map(tables.map((d) => [d.name, d])), [tables])
  const counts = useQuery({
    queryKey: ['export-counts', tables.map((d) => d.name)],
    enabled: tables.length > 0,
    queryFn: async () => Object.fromEntries(await Promise.all(tables.map(async (d) => [d.name, (await fetchList(d.name, { limit: 1 })).meta.total] as const))),
  })

  const filters = exportDateFilters(from, to)
  const run = useMutation({
    mutationFn: async (names: string[]) => {
      for (const name of names) {
        const dt = byName.get(name)
        if (!dt) continue
        const rows = await fetchAllRecords(name, filters)
        downloadCsv(`${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-records.csv`, recordsToCsv(dt.fields, rows))
      }
    },
  })

  const toggle = (name: string, checked: boolean) => setSelected((list) => (checked ? [...list, name] : list.filter((n) => n !== name)))
  const range = from && to ? `${shortDate(from)} to ${shortDate(to)}` : from ? `from ${shortDate(from)}` : to ? `up to ${shortDate(to)}` : 'all dates'
  const summary = selected.length === 0 ? 'Choose at least one table.' : `${plural(selected.length, 'table', 'tables')}, ${range}, as ${selected.length === 1 ? 'one CSV file' : 'one CSV file each'}.`
  const chosen = tables.filter((d) => selected.includes(d.name))
  const left = excludedChildTables(chosen)
  const summaryText = left.length ? `${summary} Not included: ${left.join(', ')}.` : summary

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4">
      <Card>
        <CardHeader>
          <CardTitle>Export</CardTitle>
          <CardDescription>Take your data with you, or send it to an accountant. It&apos;s yours.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <fieldset className="space-y-2.5 rounded-ws-card border p-3.5">
            <legend className="px-1.5 text-sm font-semibold">What to include</legend>
            {tables.map((d) => (
              <Checkbox key={d.name} checked={selected.includes(d.name)} onChange={(e) => toggle(d.name, e.target.checked)}>
                <span className="flex w-full justify-between gap-6">
                  <span>{d.name}</span>
                  <span className="tabular-nums text-ws-ink-3">{counts.data?.[d.name] === undefined ? '' : plural(counts.data[d.name], 'row', 'rows')}</span>
                </span>
              </Checkbox>
            ))}
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-ws-ink-2">Format</span>
              <SegmentedControl label="Format" options={EXPORT_FORMATS} value="csv" onChange={() => undefined} fullWidth />
            </div>
            <div className="flex flex-col gap-1.5">
              <Field id="export-from" label="From"><DatePicker id="export-from" label="From" mode="date" value={from} onChange={setFrom} /></Field>
              <Field id="export-to" label="To"><DatePicker id="export-to" label="To" mode="date" value={to} onChange={setTo} /></Field>
            </div>
          </div>
          <p className="m-0 text-sm text-ws-ink-2">{summaryText}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" disabled={selected.length === 0 || run.isPending} onClick={() => run.mutate(selected)}>
              {run.isPending ? 'Preparing…' : 'Download export'}
            </Button>
          </div>
          {run.isError && <p role="alert" className="text-sm text-destructive">{run.error instanceof Error ? run.error.message : 'The export could not be prepared.'}</p>}
        </CardContent>
      </Card>
    </div>
  )
}
