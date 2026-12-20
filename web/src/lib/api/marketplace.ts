import { loadRuntimeConfig } from '@/lib/runtime-config'

export interface MarketplacePackage {
  id: string; publisher: string; name: string; version: string; type: string
  summary?: string
  category?: string; outcomes?: string[]; requirements?: string[]
  components?: PublicCatalogComponent[]; engine_min_version?: string
  compatibility?: string[]; manifest_permissions?: string[]; permissions?: string[]
  capabilities?: string[]; required_services?: string[]; cleanup?: string[]
  security_status: string; pricing?: string; license?: string; review_status: string
  state: 'published'; created_at: string; updated_at: string
}

export interface PublicCatalogComponent {
  release_id: string; name: string; summary?: string; includes?: string[]
  capabilities?: string[]; selection: 'required' | 'default' | 'optional'; unlocks?: string
}

export interface PublicCatalogItem {
  package_id: string
  release_id: string
  name: string
  summary: string
  category?: string
  outcomes?: string[]
  requirements?: string[]
  components?: PublicCatalogComponent[]
  engine_min_version?: string
  version: string
  updated_at: string
}

async function cloudRequest<T>(path: string, method: 'GET' | 'POST' = 'GET', body?: unknown): Promise<T> {
  const runtime = loadRuntimeConfig()
  const base = (path.startsWith('/api/public/catalog/') ? runtime.apiBaseUrl : runtime.cloudApiBaseUrl || runtime.apiBaseUrl).replace(/\/$/, '')
  const url = buildCloudUrl(base, path, window.location.origin)
  const response = await fetch(url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  if (!response.ok) throw new Error(`Cloud marketplace request failed (${response.status})`)
  const payload = await response.json() as { data: T }
  return payload.data
}

export function buildCloudUrl(base: string, path: string, origin: string): URL {
  // API paths are canonical /api/... paths. When the runtime base is the usual
  // /api, do not concatenate that prefix twice (/api/api/... ).
  const normalizedBase = base.replace(/\/$/, '')
  const requestPath = normalizedBase.endsWith('/api') && path.startsWith('/api/') ? path.slice(4) : path
  return new URL(`${normalizedBase}${requestPath}`, origin)
}

// The signed-in workspace can browse published packages, but must not use the
// Cloud admin marketplace API (which is intentionally bearer-token protected).
export async function fetchMarketplace(): Promise<MarketplacePackage[]> {
  const items: PublicCatalogItem[] = []
  let cursor: string | null = null
  do {
    const params = new URLSearchParams()
    if (cursor) params.set('cursor', cursor)
    const query = params.toString()
    const payload = await cloudRequest<{ items: PublicCatalogItem[]; next_cursor?: string | null }>(
      `/api/public/catalog/v1/templates${query ? `?${query}` : ''}`,
    )
    items.push(...payload.items)
    cursor = payload.next_cursor || null
  } while (cursor)
  return items.map(mapPublicCatalogItem)
}

export function mapPublicCatalogItem(item: PublicCatalogItem): MarketplacePackage {
  return {
    id: item.package_id,
    publisher: 'Undakit',
    name: item.name,
    version: item.version,
    type: 'template',
    summary: item.summary,
    category: item.category,
    outcomes: item.outcomes,
    requirements: item.requirements,
    components: item.components,
    engine_min_version: item.engine_min_version,
    compatibility: [],
    manifest_permissions: [],
    permissions: [],
    capabilities: [],
    required_services: [],
    cleanup: [],
    security_status: 'reviewed',
    license: 'Not specified',
    review_status: 'published',
    state: 'published',
    created_at: item.updated_at,
    updated_at: item.updated_at,
  }
}
