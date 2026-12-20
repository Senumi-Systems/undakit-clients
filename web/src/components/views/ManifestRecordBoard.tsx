import { useQuery, useQueryClient } from '@tanstack/react-query'
import { doctypeSchemaQuery } from '@/lib/api/doctype-schema'
import { SkeletonRows } from '@/components/ui/skeleton'
import { useAuthStore } from '@/lib/auth-store'
import { useSiteSettings } from '@/lib/site-settings'
import type { Field } from '@/types/undakit'
import type { ViewComponentProps } from './registry'
import { formatRecordValue } from './registry'
import { RecordBoard } from './RecordBoard'
import { cardLayout } from './record-cards'
import { useRecordWorkflow } from './use-record-workflow'

const NON_BOARD_FIELD_TYPES = new Set(['Section Break', 'Column Break', 'Heading', 'Table', 'Password', 'JSON'])

/** A page-manifest kanban block: the same Board view as a record list, over the rows the page supplies. */
export default function ManifestRecordBoard(props: ViewComponentProps) {
  const { config, data, isLoading, onAction } = props
  const doctype = String(config.source_doctype || '')
  const queryClient = useQueryClient()
  const roles = useAuthStore((state) => state.user?.roles)
  const siteSettings = useSiteSettings()
  const schemaQuery = useQuery({
    ...doctypeSchemaQuery(doctype),
    enabled: Boolean(doctype),
  })
  const workflow = useRecordWorkflow(doctype, schemaQuery.data)

  if (isLoading || schemaQuery.isLoading) return <SkeletonRows label="pipeline" rows={4} columns={3} />
  const schema = schemaQuery.data
  if (!doctype || !schema || !workflow) {
    return <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground" role="status">This board needs a DocType with a configured workflow.</div>
  }
  const fields: Field[] = schema.doctype.fields
  const fieldByName = new Map(fields.map((field) => [field.fieldname, field]))
  const titleField = config.bindings?.title || schema.doctype.title_field || 'name'
  const shown = fields.filter((field) => !field.hidden && !NON_BOARD_FIELD_TYPES.has(field.fieldtype)).map((field) => field.fieldname)
  const layout = cardLayout(shown, (column) => fieldByName.get(column)?.fieldtype, titleField, workflow.state_field)
  const rows: Record<string, unknown>[] = Array.isArray(data?.data) ? data.data : []

  return (
    <RecordBoard
      doctype={doctype}
      workflow={workflow}
      fields={fields}
      rows={rows}
      titleOf={(row) => String(row[titleField] || row.name)}
      facts={layout.facts}
      amountField={layout.amount}
      displayValue={(row, column) => formatRecordValue(row[column], fieldByName.get(column), siteSettings.data?.currency, siteSettings.data?.currency_precision)}
      canEdit={schema.permissions?.write === true}
      roles={roles}
      onOpen={(name) => void onAction('select', { name })}
      onChanged={() => void queryClient.invalidateQueries({ queryKey: ['resource', doctype] })}
    />
  )
}
