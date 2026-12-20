import { useQueries, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { PageComponent, PageManifest, PageResource } from '@/manifest/schema/page'
import { fetchList } from '@/lib/api/resources'
import { fetchApplicationCatalog } from '@/lib/api/system'
import { queryClient } from '@/lib/query-client'
import { doctypeSchemaQuery } from '@/lib/api/doctype-schema'
import { inputFieldsFor } from '@/lib/published-queries'
import { api } from '@/lib/api/client'
import type { ViewComponentProps } from '@/components/views/registry'
import { isOwnerControlledDocType } from '@/components/views/owned-module-policy'
import { componentNeedsResource, isAllowedResourceQuery, resourcePolicyError } from './policy'

export type ResourceSimulationKind = 'normal' | 'loading' | 'empty' | 'error' | 'permission_denied' | 'offline' | 'conflict' | 'stale'

export interface ManifestResourceState {
  kind: ResourceSimulationKind
  data?: unknown
  message?: string
}

export type ResourceInteraction = {
  search: string
  filterField: string
  filterValue: string
  filterDoctype: string
  page: number
  pageSize: number
  /** Server sort for record lists, in the list API's `field ASC|DESC` form. Empty keeps the default order. */
  orderBy?: string
}

export function createSimulatedResourceState(
  manifest: PageManifest,
  kind: ResourceSimulationKind,
): Record<string, ManifestResourceState> {
  return Object.fromEntries(manifest.spec.resources.map((resource) => [resource.id, createResourceState(resource, kind)]))
}

/**
 * The latest rows this page's resource already showed, under any filter, search, sort or page. useQueries gives a
 * changed key a new observer, so keepPreviousData has nothing to keep: the list fell back to its loading skeleton
 * and unmounted the toolbar, closing the filter panel after the first letter typed. Same page and DocType only.
 */
function lastResourceData(client: QueryClient, pageName: string, resource: PageResource): unknown {
  const shown = client.getQueryCache().findAll({ queryKey: ['manifest-resource', pageName, resource.id, resource.query] })
    .filter((query) => query.state.data !== undefined && (query.queryKey[4] as PageResource['params'] | undefined)?.doctype === resource.params.doctype)
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
  return shown[0]?.state.data
}

export function useManifestRuntimeResources(
  manifest: PageManifest,
  enabled: boolean,
  interaction: ResourceInteraction,
): Record<string, ManifestResourceState> {
  const usedResourceIds = manifestResourceIds(manifest)
  const lookups = lookupResourceIds(manifest)
  // Lookup lists (such as the categories behind tabs) are never narrowed by the user's search or tab.
  const interactionFor = (resource: PageResource): ResourceInteraction => lookups.has(resource.id)
    ? { ...interaction, search: '', filterField: '', filterValue: '', filterDoctype: '', page: 1 }
    : interaction
  const client = useQueryClient()
  const queries = useQueries({
    queries: manifest.spec.resources.map((resource) => ({
      queryKey: ['manifest-resource', manifest.metadata.name, resource.id, resource.query, resource.params, ...Object.values(interactionFor(resource))],
      queryFn: () => fetchManifestResource(resource, interactionFor(resource)),
      enabled: enabled && usedResourceIds.has(resource.id),
      staleTime: 30_000,
      refetchOnMount: 'always',
      placeholderData: (previous: unknown) => previous ?? lastResourceData(client, manifest.metadata.name, resource),
    })),
  })

  return Object.fromEntries(manifest.spec.resources.map((resource, index) => {
    const query = queries[index]
    if (!enabled || !usedResourceIds.has(resource.id)) return [resource.id, createResourceState(resource, 'normal')]
    const policyError = resourcePolicyError(resource)
    if (policyError) return [resource.id, { kind: 'error', message: policyError }]
    if (query.isLoading) return [resource.id, createResourceState(resource, 'loading')]
    if (query.isError) return [resource.id, { kind: 'error', message: query.error instanceof Error ? query.error.message : 'Resource failed to load.' }]
    const data = query.data ?? { data: [], meta: { total: 0, doctype: String(resource.params.doctype || '') } }
    const filteredData = applyResourceInteraction(data, interactionFor(resource))
    const rows = isRecord(filteredData) && Array.isArray(filteredData.data) ? filteredData.data : undefined
    return [resource.id, { kind: rows?.length === 0 ? 'empty' : 'normal', data: filteredData }]
  }))
}

/** Resources a component names through `props.context` paths (`resource.field`); the page declares them, the component reads them. */
function contextResourceIds(component: PageComponent): string[] {
  const context = component.props?.context
  if (!isRecord(context)) return []
  return Object.values(context).filter((path): path is string => typeof path === 'string').map((path) => path.split('.')[0]).filter(Boolean)
}

/** Resources the page needs fetched: those named by `data`, `resource_bindings` or `props.context`, plus their `depends_on`. */
export function manifestResourceIds(manifest: PageManifest): Set<string> {
  const used = new Set<string>()
  const declared = new Set(manifest.spec.resources.map((resource) => resource.id))
  const visit = (components: PageComponent[]) => {
    for (const component of components) {
      const resourceId = component.data?.split('.')[0]
      if (resourceId) used.add(resourceId)
      else if (componentNeedsResource(component.component) && manifest.spec.resources[0]) used.add(manifest.spec.resources[0].id)
      for (const boundResourceID of Object.values(component.resource_bindings ?? {})) used.add(boundResourceID)
      for (const contextResourceID of contextResourceIds(component)) if (declared.has(contextResourceID)) used.add(contextResourceID)
      if (component.children) visit(component.children)
    }
  }
  visit(manifest.spec.layout.children)

  const pending = [...used]
  while (pending.length > 0) {
    const id = pending.pop()!
    const resource = manifest.spec.resources.find((candidate) => candidate.id === id)
    for (const dependency of resource?.depends_on ?? []) {
      if (!used.has(dependency)) {
        used.add(dependency)
        pending.push(dependency)
      }
    }
  }
  return used
}

/** Resources a component reaches only through resource_bindings roles or context paths; no component renders them as its main data. */
export function lookupResourceIds(manifest: PageManifest): Set<string> {
  const primary = new Set<string>()
  const bound = new Set<string>()
  const visit = (components: PageComponent[]) => {
    for (const component of components) {
      const main = component.data?.split('.')[0] || component.resource_bindings?.items || manifest.spec.resources[0]?.id
      if (main && (component.data || componentNeedsResource(component.component))) primary.add(main)
      for (const id of Object.values(component.resource_bindings ?? {})) bound.add(id)
      for (const id of contextResourceIds(component)) bound.add(id)
      if (component.children) visit(component.children)
    }
  }
  visit(manifest.spec.layout.children)
  return new Set([...bound].filter((id) => !primary.has(id)))
}

/** Sends the selected group as the query input of that name when the query declares one. */
export function publishedQueryInput(base: unknown, declared: string[], interaction: ResourceInteraction): unknown {
  // A resource that omits params.input runs with an empty input object.
  if (!interaction.filterField || !interaction.filterValue || !declared.includes(interaction.filterField)) return base ?? {}
  return { ...(isRecord(base) ? base : {}), [interaction.filterField]: interaction.filterValue }
}

function applyResourceInteraction(data: unknown, interaction: ResourceInteraction): unknown {
  if (!isRecord(data) || !Array.isArray(data.data)) return data
  const meta = isRecord(data.meta) ? data.meta : {}
  if (meta.server_filtered) return data
  const search = interaction.search.trim().toLowerCase()
  // A filter on a field this resource does not expose does not narrow it.
  const exposesFilterField = data.data.length === 0 || data.data.some((row) => isRecord(row) && interaction.filterField in row)
  const rows = data.data.filter((value): value is Record<string, unknown> => isRecord(value)).filter((row) => {
    const matchesSearch = !search || Object.entries(row)
      .filter(([key]) => !key.startsWith('_'))
      .some(([, value]) => String(value ?? '').toLowerCase().includes(search))
    const matchesFilter = !interaction.filterField || !interaction.filterValue || !exposesFilterField ||
      (interaction.filterDoctype && String(meta.doctype || '') !== interaction.filterDoctype) ||
      String(row[interaction.filterField] ?? '') === interaction.filterValue
    return matchesSearch && matchesFilter
  })
  return {
    ...data,
    data: rows,
    meta: { ...meta, total: search ? rows.length : Number(meta.total ?? rows.length) },
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

const RESOURCE_PAGE_SIZE = 50
const FILTER_OPERATORS = new Map<string, string>([
  ['=', '='], ['==', '='], ['equals', '='],
  ['!=', '!='], ['<>', '!='], ['not_equals', '!='],
  ['>', '>'], ['gt', '>'],
  ['>=', '>='], ['gte', '>='],
  ['<', '<'], ['lt', '<'],
  ['<=', '<='], ['lte', '<='],
  ['like', 'like'], ['in', 'in'], ['not in', 'not in'], ['not_in', 'not in'],
])

/** Combines saved component filters with the temporary filter selected in the UI.
 * Invalid saved filters fail closed so a malformed view cannot silently broaden
 * a user's result set. */
export function buildManifestListFilters(
  savedFilters: unknown,
  interaction: ResourceInteraction,
  doctype: string,
): string | undefined {
  const filters = normalizeSavedFilters(savedFilters)
  if (interaction.filterField && interaction.filterValue && (!interaction.filterDoctype || interaction.filterDoctype === doctype)) {
    filters.push([interaction.filterField, '=', interaction.filterValue])
  }
  return filters.length ? JSON.stringify(filters) : undefined
}

function normalizeSavedFilters(value: unknown): Array<[string, string, unknown]> {
  if (value == null) return []
  if (!Array.isArray(value)) throw new Error('The saved view filter is invalid.')
  return value.map((item): [string, string, unknown] => {
    let field: unknown
    let operator: unknown
    let filterValue: unknown
    if (Array.isArray(item) && item.length === 3) {
      [field, operator, filterValue] = item
    } else if (isRecord(item)) {
      ({ field, op: operator, value: filterValue } = item)
    }
    if (typeof field !== 'string' || !field.trim() || field.length > 128 || typeof operator !== 'string') {
      throw new Error('The saved view filter is invalid.')
    }
    const normalizedOperator = FILTER_OPERATORS.get(operator.trim().toLowerCase())
    if (!normalizedOperator) throw new Error(`The saved view uses an unsupported filter operator: ${operator}.`)
    if (normalizedOperator === 'in' && !Array.isArray(filterValue)) {
      throw new Error('The saved view “in” filter needs a list of values.')
    }
    if (filterValue === undefined) throw new Error('The saved view filter is missing a value.')
    return [field.trim(), normalizedOperator, filterValue]
  })
}

export async function fetchManifestResource(resource: PageResource, interaction: ResourceInteraction) {
  if (!isAllowedResourceQuery(resource.query)) throw new Error(`Unsupported resource query ${resource.query}.`)
  if (resource.query === 'document.list') {
    const doctype = String(resource.params.doctype || '')
    const configuredPageSize = Number(resource.params.page_size || resource.params.limit)
    const limit = interaction.pageSize || (Number.isFinite(configuredPageSize) && configuredPageSize > 0
      ? Math.min(Math.floor(configuredPageSize), 100)
      : RESOURCE_PAGE_SIZE)
    if (!doctype) return { data: [], meta: { total: 0, doctype: '' } }
    const schema = await queryClient.fetchQuery(doctypeSchemaQuery(doctype))
    if (isOwnerControlledDocType(schema.doctype)) throw new Error(`${doctype} is owner controlled; use a published.query resource.`)
    const filters = buildManifestListFilters(resource.params.filters, interaction, doctype)
    const result = await fetchList(doctype, { limit, offset: (interaction.page - 1) * limit, filters, search: interaction.search.trim() || undefined, order_by: interaction.orderBy || undefined })
    return { ...result, data: result.data.slice(0, limit), meta: { ...result.meta, limit, page: interaction.page, server_filtered: true } }
  }
  if (resource.query === 'published.query') {
    const owner = String(resource.params.owner_module_id)
    const name = String(resource.params.query_name)
    const catalog = await fetchApplicationCatalog()
    const query = catalog.published_queries.find((candidate) => candidate.owner_module_id === owner && candidate.name === name)
    if (!query) throw new Error(`Published query ${owner}/${name} is unavailable in the authorized catalog.`)
    const input = publishedQueryInput(resource.params.input, inputFieldsFor(catalog, query).map((field) => field.name), interaction)
    return api.forBusinessScope(catalog.business_scope).executePublishedQuery(query, input, undefined, query.page_limit)
  }
  return { data: [], meta: { total: 0, query: resource.query } }
}

const LOOKUP_INTERACTION: ResourceInteraction = { search: '', filterField: '', filterValue: '', filterDoctype: '', page: 1, pageSize: 10 }

/** Builds an on-demand lookup for a bound published.query resource: the caller's input is merged over the declared input. */
export function resourceLookup(resource: PageResource | undefined): ViewComponentProps['lookup'] {
  if (!resource || resource.query !== 'published.query' || resourcePolicyError(resource)) return undefined
  return async (input) => {
    const result = await fetchManifestResource({ ...resource, params: { ...resource.params, input: { ...(isRecord(resource.params.input) ? resource.params.input : {}), ...input } } }, LOOKUP_INTERACTION)
    return isRecord(result) && Array.isArray(result.data) ? result.data.filter(isRecord) : []
  }
}

function createResourceState(resource: PageResource, kind: ResourceSimulationKind): ManifestResourceState {
  if (kind === 'loading') return { kind }
  if (kind === 'empty') return { kind, data: { data: [], meta: { total: 0, doctype: String(resource.params.doctype || '') } } }
  if (kind === 'error') return { kind, message: 'The resource failed to load.' }
  if (kind === 'permission_denied') return { kind, message: 'You do not have access to this data yet.' }
  if (kind === 'offline') return { kind, message: 'This data is unavailable while offline.' }
  if (kind === 'conflict') return { kind, message: 'This data has a conflict that needs review.' }
  const data = { data: [], meta: { total: 0, doctype: String(resource.params.doctype || '') } }
  if (kind === 'stale') return { kind, data, message: 'Showing stale data while the resource refreshes.' }
  return { kind: 'normal', data }
}
