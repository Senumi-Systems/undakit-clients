import { useQuery, useQueryClient } from '@tanstack/react-query'
import { doctypeSchemaQuery } from '@/lib/api/doctype-schema'
import { SkeletonRows } from '@/components/ui/skeleton'
import type { Field } from '@/types/undakit'
import type { ViewComponentProps } from './registry'
import { RecordCalendar } from './RecordCalendar'
import { calendarDateField } from './record-views'
import { valueOf, type CalendarPlace } from './record-calendar'
import { useRecordWorkflow } from './use-record-workflow'

/** A page-manifest calendar block: the same Calendar view as a record list, over the rows the page supplies. */
export default function ManifestRecordCalendar(props: ViewComponentProps) {
  const { config, data, isLoading, onAction } = props
  const doctype = String(config.source_doctype || '')
  const queryClient = useQueryClient()
  const schemaQuery = useQuery({
    ...doctypeSchemaQuery(doctype),
    enabled: Boolean(doctype),
  })
  const workflow = useRecordWorkflow(doctype, schemaQuery.data)

  if (isLoading || schemaQuery.isLoading) return <SkeletonRows label="calendar" rows={4} columns={3} />
  const schema = schemaQuery.data
  const fields: Field[] = schema?.doctype.fields ?? []
  const dateField = fields.find((field) => field.fieldname === config.bindings?.date && (field.fieldtype === 'Date' || field.fieldtype === 'Datetime')) ?? calendarDateField(fields)
  if (!doctype || !schema || !workflow || !dateField) {
    return <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground" role="status">This calendar needs a DocType with a workflow and a date field.</div>
  }
  const titleField = config.bindings?.title || schema.doctype.title_field || 'name'
  const rows: Record<string, unknown>[] = Array.isArray(data?.data) ? data.data : []
  // The page hands the create request on with the day it was started on; it opens the record form there.
  const onCreate = (place: CalendarPlace) => void onAction('create', { value: valueOf(undefined, dateField.fieldtype, place), fieldname: dateField.fieldname })

  return (
    <RecordCalendar
      doctype={doctype}
      workflow={workflow}
      dateField={dateField}
      rows={rows}
      titleOf={(row) => String(row[titleField] || row.name)}
      canEdit={schema.permissions?.write === true}
      onOpen={(name) => void onAction('select', { name })}
      onCreate={onCreate}
      onChanged={() => void queryClient.invalidateQueries({ queryKey: ['resource', doctype] })}
    />
  )
}
