import { useQuery } from '@tanstack/react-query'
import { Navigate, useParams, useSearch } from '@tanstack/react-router'
import { fetchConfiguredScreen } from '@/lib/api/page-manifests'
import { ManifestRouteRenderer } from '@/manifest/runtime/ManifestRouteRenderer'
import { parseRecordListSearch } from './record-panel-route'

// The full-page record form is retired. Its routes send the person to the list, with the record panel open
// in create or edit mode; the list route reads those flags from its search (see parseRecordListSearch).

export function NewRecordRedirect() {
  const { doctype } = useParams({ from: '/workspace/$doctype/new' })
  const formRoute = `/${doctype}/new`
  const configuredForm = useQuery({
    queryKey: ['configured-screen', formRoute],
    queryFn: () => fetchConfiguredScreen(formRoute),
    staleTime: 0,
  })

  if (configuredForm.isPending || (configuredForm.isFetching && !configuredForm.data)) {
    return <div className="p-6 text-sm text-muted-foreground" role="status">Opening the configured form…</div>
  }
  if (configuredForm.isError) {
    return <div className="p-6 text-sm text-destructive" role="alert">The form could not be loaded. <button type="button" className="underline underline-offset-2" onClick={() => void configuredForm.refetch()}>Retry</button></div>
  }
  if (configuredForm.data) return <ManifestRouteRenderer route={formRoute} />

  return <Navigate to="/workspace/$doctype" params={{ doctype }} search={{ new: true }} replace />
}

// A record link opens the panel in read mode. Edit mode comes only from `?edit=true` on the link.
export function RecordOpenRedirect() {
  const { doctype, name } = useParams({ from: '/workspace/$doctype/$name' })
  const { edit } = parseRecordListSearch(useSearch({ from: '/workspace/$doctype/$name' }))
  return <Navigate to="/workspace/$doctype" params={{ doctype }} search={{ record: name, edit }} replace />
}
