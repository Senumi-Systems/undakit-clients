import { Alert } from '@/components/ui/alert'
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { applicationCatalogQueryKey, fetchApplicationCatalog, navigationQueryKey } from '@/lib/api/system'
import { useAuthStore } from '@/lib/auth-store'
import { loadRuntimeConfig } from '@/lib/runtime-config'
import { useBusinessCatalog } from '@/lib/business-catalog-context'
import { useSiteSettings } from '@/lib/site-settings'
import { Button } from '@/components/ui/button'
import { PageFrame, PageHeader } from '@/components/layout/PageFrame'
import { Breadcrumbs } from '@/components/layout/Breadcrumbs'
import { humanizeIdentifier } from '@/components/layout/module-navigation'
import { PublishedRecordDetail, PublishedRecords } from './published/PublishedRecords'
import { PublishedOperationForm } from './published/PublishedOperationForm'
import { cn } from '@/lib/utils'
import type { DocType } from '@/types/undakit'

export type OwnedModuleView = { kind: 'list' } | { kind: 'new' } | { kind: 'detail'; name: string }

function useScopedCatalog() {
  const actorId = useAuthStore((state) => state.user?.name ?? '')
  const route = navigationQueryKey()[1]
  const contextCatalog = useBusinessCatalog()
  const tenantCatalogQuery = useQuery({
    queryKey: ['application-catalog', `${loadRuntimeConfig().apiBaseUrl}|${route}`, actorId, 'tenant-bootstrap'],
    queryFn: ({ signal }) => fetchApplicationCatalog(undefined, signal),
    enabled: Boolean(actorId) && !contextCatalog,
    staleTime: 30_000,
  })
  const tenantCatalog = tenantCatalogQuery.data
  // The workspace stays on the tenant's default business scope, as RootLayout does.
  const activeScope = tenantCatalog?.business_scope
  const entityCatalogQuery = useQuery({
    queryKey: activeScope ? applicationCatalogQueryKey(activeScope, actorId) : ['application-catalog', 'not-ready'],
    queryFn: ({ signal }) => activeScope ? fetchApplicationCatalog(activeScope, signal) : Promise.reject(new Error('Business scope is not ready')),
    enabled: Boolean(actorId) && !contextCatalog && activeScope?.kind === 'legal_entity',
    staleTime: 30_000,
  })
  return {
    actorId,
    route,
    catalog: contextCatalog ?? (activeScope?.kind === 'legal_entity' ? entityCatalogQuery.data : tenantCatalog),
    loading: !contextCatalog && (tenantCatalogQuery.isLoading || (activeScope?.kind === 'legal_entity' && entityCatalogQuery.isLoading)),
    error: contextCatalog ? null : tenantCatalogQuery.error ?? entityCatalogQuery.error,
  }
}

// Owner-controlled records: lists come from the owner's published queries and
// new records from its published operations, rendered with the shared table
// and form components.
export function OwnedModuleWorkspace({ doctype, view = { kind: 'list' } }: { doctype: DocType; view?: OwnedModuleView }) {
  const navigate = useNavigate()
  const { data: settings } = useSiteSettings()
  const currency = settings?.currency || 'KES'
  const { actorId, route, catalog, loading, error } = useScopedCatalog()
  const owner = doctype.module_owner_id ?? ''
  const moduleLabel = humanizeIdentifier(owner)
  const queries = useMemo(() => catalog?.published_queries.filter((query) => query.owner_module_id === owner) ?? [], [catalog, owner])
  const operations = useMemo(() => catalog?.published_operations.filter((operation) => operation.owner_module_id === owner && operation.availability === 'available') ?? [], [catalog, owner])
  const [operationRef, setOperationRef] = useState('')
  const operation = operations.find((entry) => entry.operation_ref === operationRef) ?? operations[0]

  const toList = () => navigate({ to: '/workspace/$doctype', params: { doctype: doctype.name } })
  const toNew = () => navigate({ to: '/workspace/$doctype/new', params: { doctype: doctype.name } })
  const toRecord = (name: string) => navigate({ to: '/workspace/$doctype/$name', params: { doctype: doctype.name, name } })

  if (loading) return <PageFrame><p className="text-sm text-muted-foreground" role="status">Loading {doctype.name.toLowerCase()}…</p></PageFrame>
  if (error || !catalog) {
    return (
      <PageFrame>
        <Alert summary={`${moduleLabel} could not confirm what you can do here, so ${doctype.name.toLowerCase()} records are hidden.`} next="Reload the page, or ask an administrator if it keeps happening." />
      </PageFrame>
    )
  }

  const listCrumb = { label: doctype.name, to: view.kind === 'list' ? undefined : `/workspace/${encodeURIComponent(doctype.name)}` }
  const intentIdentity = JSON.stringify([route, actorId, catalog.business_scope, owner])

  if (view.kind === 'new') {
    return (
      <PageFrame className="space-y-6">
        <Breadcrumbs items={[{ label: moduleLabel }, listCrumb, { label: 'New' }]} />
        <PageHeader eyebrow={moduleLabel} title={operation?.presentation.title || `New ${doctype.name}`} description={operation?.presentation.description} />
        {operations.length === 0 ? (
          <p className="text-sm text-muted-foreground">{moduleLabel} has no action you can use here.</p>
        ) : (
          <>
            {operations.length > 1 && (
              <div className="inline-flex flex-wrap gap-1 rounded-lg border bg-muted/30 p-1" role="tablist" aria-label="Actions">
                {operations.map((entry) => (
                  <button key={entry.operation_ref} type="button" role="tab" aria-selected={entry.operation_ref === operation?.operation_ref} onClick={() => setOperationRef(entry.operation_ref)}
                    className={cn('rounded-md px-3 py-1.5 text-sm transition-colors', entry.operation_ref === operation?.operation_ref ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
                    {entry.presentation.title || humanizeIdentifier(entry.operation)}
                  </button>
                ))}
              </div>
            )}
            {operation && (
              <div className="rounded-xl border bg-card p-5">
                <PublishedOperationForm catalog={catalog} operation={operation} intentIdentity={intentIdentity} currency={currency} moduleLabel={moduleLabel} onViewRecord={toRecord} />
              </div>
            )}
          </>
        )}
      </PageFrame>
    )
  }

  if (view.kind === 'detail') {
    return (
      <PageFrame className="space-y-6">
        <Breadcrumbs items={[{ label: moduleLabel }, listCrumb, { label: view.name }]} />
        <PageHeader eyebrow={doctype.name} title={view.name} actions={<Button variant="outline" onClick={toList}>Back to list</Button>} />
        <PublishedRecordDetail catalog={catalog} queries={queries} recordKey={view.name} currency={currency} recordType={doctype.name} />
      </PageFrame>
    )
  }

  const primaryQuery = queries[0]
  return (
    <PageFrame width="full" className="space-y-6">
      <Breadcrumbs items={[{ label: moduleLabel }, listCrumb]} />
      <PageHeader
        eyebrow={moduleLabel}
        title={primaryQuery?.presentation.title || doctype.name}
        description={primaryQuery?.presentation.description}
        actions={operation ? <Button onClick={toNew}><Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />{operation.presentation.title || `New ${doctype.name}`}</Button> : undefined}
      />
      <PublishedRecords catalog={catalog} queries={queries} onOpen={toRecord} emptyAction={operation?.presentation.title} recordType={doctype.name} />
    </PageFrame>
  )
}
