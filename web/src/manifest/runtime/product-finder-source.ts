import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { PageResource } from '@/manifest/schema/page'
import type { ApplicationCatalog } from '@/generated/engine-v2'
import { fetchApplicationCatalog } from '@/lib/api/system'
import { api } from '@/lib/api/client'
import { getSitePrefix } from '@/lib/basepath'
import { catalogueKey, type CatalogueSource } from '@/lib/till-catalogue'
import { resourcePolicyError } from './policy'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * The paged source behind a bound published query, or null when the resource is not a published query
 * the signed-in catalogue lists. The catalogue cache keys on it, so one site, scope, query and input share one copy.
 */
export function catalogueSourceFor(resource: PageResource, catalog: ApplicationCatalog, site: string): CatalogueSource | null {
  if (resource.query !== 'published.query' || resourcePolicyError(resource)) return null
  const owner = String(resource.params.owner_module_id)
  const name = String(resource.params.query_name)
  const query = catalog.published_queries.find((candidate) => candidate.owner_module_id === owner && candidate.name === name)
  if (!query) return null
  const input = isRecord(resource.params.input) ? resource.params.input : {}
  const scoped = api.forBusinessScope(catalog.business_scope)
  return {
    key: catalogueKey({ site, scope: catalog.business_scope, query, input }),
    fetchPage: (cursor) => scoped.executePublishedQuery(query, input, cursor ?? '', query.page_limit),
  }
}

/** Loads the catalogue description once and resolves the source for one bound resource. Null until both are known. */
export function useCatalogueSource(resource: PageResource | undefined): CatalogueSource | null {
  const enabled = resource?.query === 'published.query'
  const catalog = useQuery({
    queryKey: ['till-catalogue-source', getSitePrefix()],
    queryFn: () => fetchApplicationCatalog(),
    enabled,
    staleTime: 5 * 60_000,
  })
  return useMemo(() => {
    if (!enabled || !resource || !catalog.data) return null
    return catalogueSourceFor(resource, catalog.data, getSitePrefix() || window.location.host)
  }, [enabled, resource, catalog.data])
}
