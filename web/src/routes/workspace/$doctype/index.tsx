import { Kbd } from '@/components/ui/kbd'
import { doctypeSchemaQuery, preloadRecordFormProps } from '@/lib/api/doctype-schema'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { DocType } from '@/types/undakit'
import { ManifestRenderer } from '@/manifest/runtime/ManifestRenderer'
import { createStandardPageManifest } from '@/manifest/runtime/standard-pages'
import type { PageManifest } from '@/manifest/schema/page'
import { validatePageManifestContract } from '@/manifest/schema/page'
import { PageFrame } from '@/components/layout/PageFrame'
import { humanizeIdentifier } from '@/components/layout/module-navigation'
import { doctypeLabel } from '@/components/layout/sidebar-model'
import { isTypingTarget } from '@/components/layout/keyboard-shortcuts'
import { requestRecordCreate } from '@/components/views/record-create'
import { fetchConfiguredScreen, fetchPageManifests } from '@/lib/api/page-manifests'
import { UndakitApiError } from '@/lib/api/client'
import { plainTableSource } from '@/manifest/runtime/page-purpose'
import { ManifestRouteRenderer } from '@/manifest/runtime/ManifestRouteRenderer'
import { normalizeManifestRoute } from '@/manifest/runtime/policy'
import { OwnedModuleWorkspace, type OwnedModuleView } from '@/components/views/OwnedModuleWorkspace'
import { isOwnerControlledDocType } from '@/components/views/owned-module-policy'
import { usePageManifest } from '@/lib/page-runtime'
import { useAdminAccess } from '@/lib/admin-access'
import { applySavedTableView, savedTableViewsForDoctype } from '../table-views'
import { RecordTableSavedViewsContext } from '@/components/views/record-table-saved-views'
import { RecordViewRouteProvider, RecordViewSwitcher } from '@/components/views/RecordViewTabs'
import { parseRecordListSearch, RecordPanelRouteContext, useSplitView, type RecordListSearch, type RecordPanelRoute } from '@/components/views/record-panel-route'
import { activeFilterRules, applyListFilters, NO_FILTERS } from '@/lib/list-filters'
import { useRecordCounts } from '@/components/views/record-counts'
import { useUIStore } from '@/lib/ui-store'
import { cn } from '@/lib/utils'

/** A screen that only lists this route's own DocType (plain or filtered) is served by the standard sheet. */
function isOwnTableScreen(manifest: PageManifest, doctype: string): boolean {
  if (plainTableSource(manifest)) return true
  const [resource] = manifest.spec.resources
  return manifest.spec.resources.length === 1 && resource.query === 'document.list'
    && normalizeManifestRoute(`/${String(resource.params.doctype)}`) === normalizeManifestRoute(`/${doctype}`)
}

/** 4xx answers say the DocType is absent or hidden; anything else is a failed lookup. */
function isMissing(error: unknown): boolean {
  return error instanceof UndakitApiError && error.status >= 400 && error.status < 500
}

export default function ListPage() {
  const { doctype } = useParams({ from: '/workspace/$doctype' })
  const navigate = useNavigate()
  const [selectedTableViewRoute, setSelectedTableViewRoute] = useState('')
  const { isAdmin } = useAdminAccess()
  // The open record, and the panel's new-record and edit modes, live in the URL, so reload reopens them and Back closes them.
  const listSearch = parseRecordListSearch(useSearch({ strict: false }) as Record<string, unknown>)
  const openRecordName = listSearch.record ?? null
  const creatingRecord = listSearch.new === true
  const createOn = listSearch.on
  const editingRecord = listSearch.edit === true
  const splitView = useSplitView()
  const setOpenRecordName = useCallback((name: string | null, options: { replace: boolean }) => {
    // Opening a record, or closing the panel, always ends a new-record or edit request.
    void navigate({ from: '/workspace/$doctype/', search: (previous: RecordListSearch) => ({ ...previous, record: name ?? undefined, new: undefined, on: undefined, edit: undefined }), replace: options.replace })
  }, [navigate])
  const startCreate = useCallback((on?: string) => {
    void navigate({ from: '/workspace/$doctype/', search: (previous: RecordListSearch) => ({ ...previous, record: undefined, new: true, on, edit: undefined }) })
  }, [navigate])
  const recordRoute = useMemo<RecordPanelRoute>(
    () => ({ name: openRecordName, setName: setOpenRecordName, creating: creatingRecord, createOn, startCreate, editing: editingRecord }),
    [openRecordName, setOpenRecordName, creatingRecord, createOn, startCreate, editingRecord],
  )

  const pageManifestsQuery = useQuery({
    queryKey: ['page-manifests'],
    queryFn: fetchPageManifests,
    // The list is admin-only; other actors would get a guaranteed 403 per mount.
    enabled: isAdmin,
    staleTime: 60_000,
  })

  const screenRoute = normalizeManifestRoute(`/${doctype}`)
  // The by-route endpoint is open to every actor, unlike the admin-only list. A
  // plain table screen is just this DocType's own list, so it is not "configured".
  const screenQuery = useQuery({
    queryKey: ['configured-screen', screenRoute],
    queryFn: () => fetchConfiguredScreen(screenRoute),
    // "No configured screen" (null) is a stable answer, so a route is probed once per session
    // rather than on every visit; a configured screen is still re-read on mount. Realtime
    // page and DocType changes invalidate this key.
    staleTime: (query) => (query.state.data === null ? Infinity : 0),
    refetchOnMount: true,
  })
  const configuredScreen = screenQuery.data && !isOwnTableScreen(screenQuery.data, doctype) ? screenQuery.data : undefined
  const schemaQuery = useQuery({
    ...doctypeSchemaQuery(doctype),
    // Resolve registered workflow routes before treating the path segment as
    // a DocType, so `/workspace/pos` does not issue a guaranteed 404 first.
    enabled: screenQuery.isSuccess && !configuredScreen,
  })
  const tableViews = useMemo(() => savedTableViewsForDoctype(pageManifestsQuery.data || [], doctype), [pageManifestsQuery.data, doctype])
  const selectedTableView = tableViews.find((view) => view.route === selectedTableViewRoute)
  const selectedViewQuery = usePageManifest({ route: selectedTableView?.route || '', enabled: Boolean(selectedTableView) })
  const selectedViewManifest = selectedViewQuery.data?.spec.route === selectedTableView?.route
    ? selectedViewQuery.data
    : undefined
  const selectedTableViewPending = Boolean(selectedTableView && !selectedViewManifest && selectedViewQuery.isFetching)

  const dt: DocType | undefined = schemaQuery.data?.doctype
  // The URL segment is the resource name ("supplier"); the record table, its filters, sort and match count are
  // keyed by the DocType name ("Supplier"). List state uses the name; navigation keeps the URL segment.
  const doctypeName = dt?.name ?? doctype
  const canCreate = schemaQuery.data?.permissions?.create === true
  // The header count is the list's own match count; "shown of total" while a filter, search or saved view narrows it.
  const [searchTerm, setSearchTerm] = useState('')
  const filterState = useUIStore((store) => store.filterStates[doctypeName])
  const sort = useUIStore((store) => store.sortStates[doctypeName]) ?? ''
  const setSortState = useUIStore((store) => store.setSortState)
  const counts = useRecordCounts({
    doctype: doctypeName,
    narrowed: activeFilterRules(filterState ?? NO_FILTERS).length > 0 || searchTerm.trim() !== '' || selectedTableView !== undefined,
    enabled: dt !== undefined && !isOwnerControlledDocType(dt),
  })
  const standardManifest = useMemo(() => (dt ? createStandardPageManifest(dt, 'overview') : null), [dt])
  const selectedManifestWithSavedFilter = useMemo(() => selectedTableView && standardManifest
    ? applySavedTableView(standardManifest, selectedViewManifest, doctypeName)
    : null, [selectedTableView, standardManifest, selectedViewManifest, doctypeName])
  const selectedTableViewError = Boolean(selectedTableView && (selectedViewQuery.isError || (selectedViewQuery.isSuccess && !selectedViewQuery.isFetching && !selectedManifestWithSavedFilter)))
  const manifest = selectedTableView ? selectedManifestWithSavedFilter || standardManifest : standardManifest
  const listManifest = useMemo(() => (manifest ? applyListFilters(manifest, doctypeName, filterState) : null), [manifest, doctypeName, filterState])
  const issues = useMemo(() => (manifest ? validatePageManifestContract(manifest) : []), [manifest])
  const savedViewChips = useMemo(() => ({
    views: tableViews.map((view) => ({ route: view.route, label: view.label || view.name })),
    selectedRoute: selectedTableViewRoute,
    onSelect: setSelectedTableViewRoute,
  }), [tableViews, selectedTableViewRoute])
  useEffect(() => setSelectedTableViewRoute(''), [doctype])
  // N starts a new record, as the header button does. Typing keys and modifier chords are left alone.
  // The URL segment is the DocType's resource name ("sale"); the record table answers to its DocType name ("Sale").
  const createTarget = dt?.name ?? doctype
  useEffect(() => {
    if (!canCreate) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'n' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || isTypingTarget(event.target)) return
      event.preventDefault()
      requestRecordCreate(createTarget)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [canCreate, createTarget])
  const handleAction = useMemo(() => (actionId: string, context: Record<string, unknown>) => {
    if (actionId === 'create') {
      navigate({ to: '/workspace/$doctype', params: { doctype }, search: { new: true } })
      return
    }
    if (actionId === 'search') {
      setSearchTerm(typeof context.value === 'string' ? context.value : '')
      return
    }
    if (actionId === 'sort') {
      setSortState(doctypeName, String(context.orderBy || ''))
      return
    }
    if (actionId !== 'select') return
    const name = typeof context.name === 'string' ? context.name : ''
    if (!name) return
    navigate({ to: '/workspace/$doctype/$name', params: { doctype, name } })
  }, [doctype, doctypeName, navigate, setSortState])

  if (screenQuery.isLoading) {
    return (
      <div className="p-8 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  // A configured screen owns its route and needs no DocType schema (the schema
  // query is disabled for it), so resolve it before the schema checks.
  if (configuredScreen) return <ManifestRouteRenderer route={screenRoute} />

  const lookupError = screenQuery.isError ? screenQuery : schemaQuery.isError && !isMissing(schemaQuery.error) ? schemaQuery : undefined
  if (lookupError) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-3" role="alert">
        <p className="text-muted-foreground">Could not load "{doctype}". Try again.</p>
        <Button variant="outline" onClick={() => void lookupError.refetch()}>Retry</Button>
      </div>
    )
  }

  if (schemaQuery.isPending) {
    return (
      <div className="p-8 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (schemaQuery.isError || !dt) {
    return (
      <div className="flex h-64 items-center justify-center">
        <p className="text-muted-foreground">DocType "{doctype}" not found.</p>
      </div>
    )
  }

  if (isOwnerControlledDocType(dt)) {
    const ownedView: OwnedModuleView = creatingRecord ? { kind: 'new' } : openRecordName ? { kind: 'detail', name: openRecordName } : { kind: 'list' }
    return <OwnedModuleWorkspace doctype={dt} view={ownedView} />
  }

  if (!manifest) return null

  return (
    <PageFrame width="full" className={cn('undakit-page-frame--flush relative', openRecordName && splitView && 'undakit-page-frame--record-split')}>
      <div className="@container/list flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-xl font-bold tracking-[-0.01em] text-ws-ink">{doctypeLabel(dt)}</h1>
        {counts.total !== undefined && <span className="text-sm text-ws-ink-3">{counts.shown !== undefined ? `${counts.shown} of ${counts.total}` : `${counts.total} ${counts.total === 1 ? 'record' : 'records'}`}</span>}
        <RecordViewSwitcher schema={schemaQuery.data} />
        {canCreate && (
          <Button type="button" className="ml-auto @max-[760px]/ws:hidden" {...preloadRecordFormProps(dt.name)} onClick={() => requestRecordCreate(dt.name)}>
            <Plus className="h-4 w-4" />New {humanizeIdentifier(dt.name).toLowerCase()}
            <Kbd keys="N" inverse />
          </Button>
        )}
      </div>

      {selectedTableViewPending ? (
        <div className="space-y-3" role="status" aria-live="polite"><Skeleton className="h-10 w-full" /><Skeleton className="h-64 w-full" /><span className="sr-only">Loading saved table view…</span></div>
      ) : selectedTableViewError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed bg-card p-6 text-sm text-destructive" role="alert">
          <span>This saved view is unavailable for the current table. Your records have not been filtered.</span>
          <Button type="button" variant="outline" onClick={() => setSelectedTableViewRoute('')}>Show all records</Button>
        </div>
      ) : issues.length > 0 ? (
        <div className="rounded-xl border border-dashed bg-card p-6">
          <h2 className="text-lg font-semibold">Manifest needs attention</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {issues.map((issue) => (
              <li key={`${issue.path}:${issue.message}`} className="rounded-lg bg-muted/40 p-2">
                <span className="font-mono text-xs text-destructive">{issue.path}</span>
                <span className="block text-muted-foreground">{issue.message}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <RecordViewRouteProvider schema={schemaQuery.data}>
          <RecordTableSavedViewsContext.Provider value={savedViewChips}>
            <RecordPanelRouteContext.Provider value={recordRoute}>
              <ManifestRenderer manifest={listManifest ?? manifest} mode="runtime" orderBy={sort} onAction={handleAction} />
            </RecordPanelRouteContext.Provider>
          </RecordTableSavedViewsContext.Provider>
        </RecordViewRouteProvider>
      )}
    </PageFrame>
  )
}
