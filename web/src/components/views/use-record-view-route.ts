import { useNavigate, useSearch } from '@tanstack/react-router'
import type { DocTypeSchema } from '@/types/undakit'
import { useRecordWorkflow } from './use-record-workflow'
import { parseRecordListSearch, type RecordListSearch } from './record-panel-route'
import { resolveRecordView, supportedRecordViews, visibleRecordViews, type RecordView, type RecordViewRoute } from './record-views'

/** The list's views and the one it shows: from the record type's support and the `?view=` search param. Unknown or unsupported means Grid. */
export function useRecordViewRoute(schema: DocTypeSchema | undefined): RecordViewRoute {
  const navigate = useNavigate()
  const requested = parseRecordListSearch(useSearch({ strict: false }) as Record<string, unknown>).view
  const workflow = useRecordWorkflow(schema?.doctype.name ?? '', schema)
  const views = visibleRecordViews(supportedRecordViews(schema, workflow))
  const setView = (view: RecordView) => {
    void navigate({ from: '/workspace/$doctype/', search: (previous: RecordListSearch) => ({ ...previous, view: view === 'grid' ? undefined : view }) })
  }
  return { view: resolveRecordView(requested, views), views, setView }
}
