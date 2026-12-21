import { Suspense, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Ban, CloudOff, Loader2, RefreshCcw, ShieldAlert, WifiOff } from 'lucide-react'
import type { PageComponent, PageManifest, PageResource } from '@/manifest/schema/page'
import { resolveComponentEntry, UnsupportedComponent, type RegisteredComponentConfig } from '../../components/views/registry'
import { Badge, Button } from '../../components/views/StudioPrimitives'
import { cn } from '../../lib/utils'
import { buildManifestListFilters, fetchManifestResource, resourceLookup, useManifestRuntimeResources } from './manifest-resources'
import { useCatalogueSource } from './product-finder-source'
import { RegisterLayout } from './RegisterLayout'
import { SessionGate } from './SessionGate'
import { registerContextValue } from './session-gate'
import type { ManifestResourceState, ResourceInteraction, ResourceSimulationKind } from './manifest-resources'
import { EmailExportAction } from '@/components/views/EmailExportAction'

export { createSimulatedResourceState } from './manifest-resources'
export type { ManifestResourceState, ResourceSimulationKind } from './manifest-resources'

function hasListRows(state: ManifestResourceState | undefined): boolean {
  if (!state || state.kind === 'loading' || state.kind === 'empty' || state.kind === 'error' || state.kind === 'offline' || state.kind === 'permission_denied' || state.kind === 'conflict') return false
  const data = state.data
  if (typeof data !== 'object' || data === null || !('data' in data)) return false
  return Array.isArray(data.data) && data.data.length > 0
}

export type ManifestRenderMode = 'editor' | 'preview' | 'runtime'

export interface ManifestRendererProps {
  manifest: PageManifest
  mode: ManifestRenderMode
  resourceState?: Record<string, ManifestResourceState>
  selectedComponentId?: string | null
  onSelectComponent?: (id: string | null) => void
  onDuplicateComponent?: (component: PageComponent) => void
  onRemoveComponent?: (id: string) => void
  onAction?: (actionId: string, context: Record<string, unknown>) => void | Promise<unknown>
  /** Server sort of the record list, owned by the caller. Omitted: the renderer keeps its own. */
  orderBy?: string
  className?: string
}

export function ManifestRenderer({
  manifest,
  mode,
  resourceState,
  selectedComponentId,
  onSelectComponent,
  onDuplicateComponent,
  onRemoveComponent,
  onAction,
  orderBy: controlledOrderBy,
  className,
}: ManifestRendererProps) {
  const [interaction, setInteraction] = useState<ResourceInteraction>({ search: '', filterField: '', filterValue: '', filterDoctype: '', page: 1, pageSize: 50 })
  const [querySearch, setQuerySearch] = useState(interaction.search)
  useEffect(() => {
    const timeout = setTimeout(() => setQuerySearch(interaction.search), 250)
    return () => clearTimeout(timeout)
  }, [interaction.search])
  const orderBy = controlledOrderBy ?? interaction.orderBy
  const queryInteraction = useMemo(() => ({ ...interaction, search: querySearch, orderBy }), [interaction, querySearch, orderBy])
  const runtimeResources = useManifestRuntimeResources(manifest, !resourceState, queryInteraction)
  const resources = resourceState ?? runtimeResources
  const listResource = mode === 'runtime' && manifest.spec.resources.length === 1
    ? manifest.spec.resources.find((resource) => resource.query === 'document.list')
    : undefined
  const layoutType = manifest.spec.layout.type
  const regions = regionsForLayout(layoutType)
  const regionComponents = (regionId: string) => manifest.spec.layout.children
    .filter((component) => (component.region || 'main') === regionId)
    .sort((a, b) => a.position - b.position)
  const renderComponent = (component: PageComponent) => (
    <ManifestComponentRenderer
      key={component.id}
      component={component}
      manifest={manifest}
      mode={mode}
      resources={resources}
      searchValue={interaction.search}
      filterValue={interaction.filterValue}
      orderBy={orderBy}
      selected={selectedComponentId === component.id}
      onSelectComponent={onSelectComponent}
      onDuplicateComponent={onDuplicateComponent}
      onRemoveComponent={onRemoveComponent}
      onAction={(actionId, context) => {
        if (actionId === 'search') setInteraction((current) => ({ ...current, search: String(context.value || ''), page: 1 }))
        if (actionId === 'filter') setInteraction((current) => ({
          ...current,
          filterField: String(context.field || ''),
          filterValue: String(context.value || ''),
          filterDoctype: String(context.doctype || ''),
          page: 1,
        }))
        if (actionId === 'sort') setInteraction((current) => ({ ...current, orderBy: String(context.orderBy || ''), page: 1 }))
        if (actionId === 'page') setInteraction((current) => ({ ...current, page: Math.max(1, Number(context.page) || 1) }))
        if (actionId === 'page_size') setInteraction((current) => ({ ...current, page: 1, pageSize: Math.max(1, Number(context.pageSize) || 50) }))
        return onAction?.(actionId, context)
      }}
    />
  )

  if (layoutType === 'register' && mode !== 'editor') {
    const slot = (regionId: string) => {
      const components = regionComponents(regionId)
      return components.length > 0 ? components.map(renderComponent) : undefined
    }
    // The payment step is its own sheet, opened by Take payment; the sale shows only lines and totals.
    const sideComponents = regionComponents('side')
    const saleComponents = sideComponents.filter((component) => component.component !== 'tender_panel')
    const paymentComponents = sideComponents.filter((component) => component.component === 'tender_panel')
    const sale = saleComponents.length > 0 ? saleComponents.map(renderComponent) : undefined
    const payment = paymentComponents.length > 0 ? paymentComponents.map(renderComponent) : undefined
    return (
      <div className={className} data-manifest-render-mode={mode}>
        {mode === 'runtime' ? (
          <SessionGate manifest={manifest}>
            {(chip, actions, shift) => <RegisterLayout main={slot('main')} side={sale} payment={payment} status={chip || slot('status') ? <>{chip}{slot('status')}</> : undefined} actions={actions || slot('actions') ? <>{actions}{slot('actions')}</> : undefined} shift={shift} />}
          </SessionGate>
        ) : <RegisterLayout main={slot('main')} side={sale} payment={payment} status={slot('status')} actions={slot('actions')} />}
      </div>
    )
  }

  return (
    <div className={cn('space-y-4', className)} data-manifest-render-mode={mode}>
      <div className={layoutClass(layoutType)}>
        {regions.map((region) => {
          const components = regionComponents(region.id)
          return (
            <section
              key={region.id}
              className={regionClass(layoutType, region.id)}
              aria-label={region.label}
              data-manifest-region={region.id}
            >
              {mode === 'editor' && (
                <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-foreground/70">
                  <span className="h-2 w-2 rounded-full bg-foreground/60" />
                  {region.label}
                </div>
              )}
              {components.length === 0 && mode === 'editor' ? (
                <div className="flex min-h-40 items-center justify-center rounded-xl border border-dashed border-black/10 bg-muted/20 p-6 text-center text-sm text-foreground/70">
                  Add a block to this region from the palette.
                </div>
              ) : components.map(renderComponent)}
            </section>
          )
        })}
      </div>
      {listResource && hasListRows(resources[listResource.id]) && <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
        <EmailExportAction
          doctype={String(listResource.params.doctype || '')}
          label="Email filtered export"
          request={{
            filters: buildManifestListFilters(listResource.params.filters, queryInteraction, String(listResource.params.doctype || '')),
            search: querySearch.trim() || undefined,
            order_by: orderBy || undefined,
          }}
        />
      </div>}
    </div>
  )
}

export function ManifestComponentRenderer({
  component,
  manifest,
  mode,
  resources,
  searchValue,
  filterValue,
  orderBy,
  selected,
  onSelectComponent,
  onDuplicateComponent,
  onRemoveComponent,
  onAction,
}: {
  component: PageComponent
  manifest: PageManifest
  mode: ManifestRenderMode
  resources: Record<string, ManifestResourceState>
  searchValue?: string
  filterValue?: string
  orderBy?: string
  selected?: boolean
  onSelectComponent?: (id: string | null) => void
  onDuplicateComponent?: (component: PageComponent) => void
  onRemoveComponent?: (id: string) => void
  onAction?: (actionId: string, context: Record<string, unknown>) => void | Promise<unknown>
}) {
  const entry = resolveComponentEntry(component.component, manifest.spec.capabilities)
  const registeredComponent = useMemo(() => pageComponentToRegisteredConfig(component), [component])
  const resource = resolveComponentResource(component, manifest.spec.resources, resources)
  // Context paths name page resources directly (`session.register`), so those resources are passed too.
  const contextIds = Object.values(registeredComponent.context ?? {}).map((path) => path.split('.')[0])
  const boundResources = Object.fromEntries([
    ...contextIds.map((resourceID) => [resourceID, resources[resourceID]]),
    ...Object.entries(component.resource_bindings ?? {}).map(([role, resourceID]) => [role, resources[resourceID]]),
  ])
  const disabled = mode !== 'runtime'
  const lookupId = component.resource_bindings?.lookup ?? component.data?.split('.')[0]
  const lookup = useMemo(() => disabled ? undefined : resourceLookup(manifest.spec.resources.find((candidate) => candidate.id === lookupId)), [disabled, lookupId, manifest.spec.resources])
  // The product finder searches a device copy of its bound published query; other components never load one.
  const catalogueResource = component.component === 'product_finder' ? manifest.spec.resources.find((candidate) => candidate.id === component.resource_bindings?.items) : undefined
  const catalogue = useCatalogueSource(disabled ? undefined : catalogueResource)
  // The stock role is a second device copy, refreshed with the catalogue; the till's location comes from the register context.
  const stockResource = component.component === 'product_finder' ? manifest.spec.resources.find((candidate) => candidate.id === component.resource_bindings?.stock) : undefined
  const stockCatalogue = useCatalogueSource(disabled ? undefined : stockResource)
  const sessionLocation = component.component === 'product_finder' ? registerContextValue(manifest, resources, 'location') : undefined
  const showChrome = mode === 'editor'
  const selectable = !!onSelectComponent && mode === 'runtime'

  const children = component.children?.map((child) => (
    <ManifestComponentRenderer
      key={child.id}
      component={child}
      manifest={manifest}
      mode={mode}
      resources={resources}
      selected={false}
      onSelectComponent={onSelectComponent}
      onDuplicateComponent={onDuplicateComponent}
      onRemoveComponent={onRemoveComponent}
      onAction={onAction}
    />
  ))

  const Component = entry?.component

  const body = !entry || !Component ? (
    <UnsupportedComponent config={registeredComponent} onAction={() => {}} />
  ) : shouldRenderResourceState(resource) ? (
    <ResourceStateBlock state={resource} />
  ) : (
    <Suspense fallback={<ComponentLoading />}>
      <Component
        config={registeredComponent}
        data={resource?.data}
        resources={boundResources}
        searchValue={searchValue}
        filterValue={filterValue}
        orderBy={orderBy}
        lookup={lookup}
        catalogue={catalogue}
        stockCatalogue={stockCatalogue}
        sessionLocation={sessionLocation}
        isLoading={resource?.kind === 'loading'}
        disabled={disabled}
        readonly={disabled}
        onAction={(actionId, context) => {
          if (disabled) return
          return onAction?.(actionId, { ...context, _component: component.id })
        }}
      >
        {children}
      </Component>
    </Suspense>
  )

  if (!showChrome) {
    return (
      <div
        data-component-id={component.id}
        data-component-type={component.component}
        className={cn(
          selectable && 'group relative rounded-xl outline outline-2 outline-transparent outline-offset-2 transition-colors hover:outline-primary/30',
          selected && 'outline-primary ring-2 ring-primary/20',
        )}
        role={selectable ? 'button' : undefined}
        tabIndex={selectable ? 0 : undefined}
        aria-pressed={selectable ? selected : undefined}
        onClick={(event) => {
          if (!selectable) return
          event.stopPropagation()
          onSelectComponent?.(component.id)
        }}
        onKeyDown={(event) => {
          if (!selectable) return
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSelectComponent?.(component.id)
          }
        }}
      >
        {body}
      </div>
    )
  }

  return (
    <div
      data-component-id={component.id}
      data-component-type={component.component}
      className={cn(
        'group relative rounded-xl border-2 p-2 text-foreground transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        selected ? 'border-primary bg-primary/5 ring-2 ring-primary/20' : 'border-black/10 hover:border-primary/40',
      )}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={(event) => {
        event.stopPropagation()
        onSelectComponent?.(component.id)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelectComponent?.(component.id)
        }
      }}
    >
      <div className="pointer-events-none absolute left-3 top-3 z-10 flex items-center gap-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100">
        <Badge variant="secondary" className="font-mono text-[10px] shadow-sm">{component.component}@{component.version}</Badge>
        {component.data && <Badge variant="outline" className="font-mono text-[10px] shadow-sm">{component.data}</Badge>}
      </div>
      <div className="absolute right-3 top-3 z-20 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="h-7 px-2 text-[11px]"
          onClick={(event) => {
            event.stopPropagation()
            onDuplicateComponent?.(component)
          }}
        >
          Duplicate
        </Button>
        <Button
          type="button"
          size="sm"
          variant="destructive"
          className="h-7 px-2 text-[11px]"
          onClick={(event) => {
            event.stopPropagation()
            onRemoveComponent?.(component.id)
          }}
        >
          Remove
        </Button>
      </div>
      <div className="min-h-10 rounded-lg bg-background/90 text-foreground">{body}</div>
    </div>
  )
}

function pageComponentToRegisteredConfig(component: PageComponent): RegisteredComponentConfig {
  const configuredActions = Array.isArray(component.props.actions)
    ? component.props.actions.filter((item): item is Record<string, any> => Boolean(item && typeof item === 'object'))
    : []
  return {
    id: component.id,
    type: component.component,
    version: component.version,
    region: component.region,
    label: String(component.props.title || component.component.replace(/_/g, ' ')),
    source_doctype: String(component.props.source_doctype || ''),
    capabilities: component.required_capabilities,
    bindings: component.props.bindings as Record<string, string> | undefined,
    resource_bindings: component.resource_bindings,
    context: component.props.context as Record<string, string> | undefined,
    actions: configuredActions.length > 0 ? configuredActions.map((item) => ({
      id: String(item.id || item.type || 'action'),
      trigger: String(item.trigger || 'on_click'),
      type: String(item.type || 'command'),
      config: (item.config && typeof item.config === 'object' ? item.config : {}) as Record<string, any>,
    })) : component.actions?.map((id) => ({
      id,
      trigger: 'on_click',
      type: 'command',
      config: {},
    })),
    desktop_columns: component.props.desktop_columns as string[] | undefined,
    mobile_columns: component.props.mobile_columns as string[] | undefined,
    components: component.children?.map(pageComponentToRegisteredConfig),
    position: component.position,
    span: component.span,
  }
}

function resolveComponentResource(
  component: PageComponent,
  resources: PageResource[],
  states: Record<string, ManifestResourceState>,
): ManifestResourceState | undefined {
  const id = component.data?.split('.')[0] || component.resource_bindings?.items || resources[0]?.id
  return id ? states[id] : undefined
}

function shouldRenderResourceState(state: ManifestResourceState | undefined): boolean {
  return !!state && ['error', 'permission_denied', 'offline', 'conflict', 'stale'].includes(state.kind)
}

function ResourceStateBlock({ state }: { state?: ManifestResourceState }) {
  const icon = state?.kind === 'permission_denied' ? ShieldAlert :
    state?.kind === 'offline' ? WifiOff :
      state?.kind === 'conflict' ? AlertTriangle :
        state?.kind === 'error' ? Ban :
          state?.kind === 'stale' ? RefreshCcw :
            CloudOff
  const Icon = icon
  return (
    <div className="rounded-lg border border-dashed bg-muted/20 p-6 text-center" role="status">
      <Icon className="mx-auto h-6 w-6 text-muted-foreground" />
      <p className="mt-2 text-sm font-medium">{resourceStateTitle(state?.kind)}</p>
      <p className="mt-1 text-xs text-muted-foreground">{state?.message || 'The resource is not ready.'}</p>
    </div>
  )
}

function ComponentLoading() {
  return (
    <div className="flex items-center justify-center p-8" role="status" aria-live="polite">
      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
    </div>
  )
}

function resourceStateTitle(kind?: ResourceSimulationKind): string {
  if (kind === 'permission_denied') return 'You do not have access to this yet'
  if (kind === 'offline') return 'Offline'
  if (kind === 'conflict') return 'Needs review'
  if (kind === 'error') return 'Could not load this block'
  if (kind === 'stale') return 'Refreshing'
  return 'Resource unavailable'
}

function layoutClass(layout: PageManifest['spec']['layout']['type']): string {
  switch (layout) {
    case 'two_panel':
    case 'register':
      return 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]'
    case 'three_panel':
      return 'grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)_280px]'
    case 'grid':
      return 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12'
    case 'single':
    default:
      return 'space-y-4'
  }
}

function regionClass(layout: PageManifest['spec']['layout']['type'], region: string): string {
  if (layout === 'grid') return 'col-span-full space-y-4'
  if (layout === 'single') return 'space-y-4'
  if (layout === 'two_panel') return region === 'side' ? 'min-w-0 space-y-4' : 'min-w-0 space-y-4'
  return 'min-w-0 space-y-4'
}

function regionsForLayout(layout: PageManifest['spec']['layout']['type']): Array<{ id: string; label: string }> {
  if (layout === 'two_panel') return [{ id: 'main', label: 'Main content' }, { id: 'side', label: 'Sidebar' }]
  if (layout === 'register') return [{ id: 'status', label: 'Status' }, { id: 'actions', label: 'Header actions' }, { id: 'main', label: 'Main content' }, { id: 'side', label: 'Side panel' }]
  if (layout === 'three_panel') return [{ id: 'left', label: 'Left panel' }, { id: 'main', label: 'Main content' }, { id: 'right', label: 'Right panel' }]
  return [{ id: 'main', label: 'Content' }]
}
