import { api, UndakitApiError } from './client'
import { recordsWritten } from '../record-writes'
import type { PageManifest } from '@/manifest/schema/page'

export interface PageManifestListEntry {
  name: string
  route: string
  layout: string
  label: string
  module: string
  status: string
  source_doctype?: string
  task_outcome?: string
  /** Plain lists duplicate the sheet; filter-only lists are saved views on that sheet. */
  purpose?: 'record_list' | 'table_view' | 'workflow' | string
}

/** Lists configured screens. The Engine serves this to administrators only, so a
 * 403 means "this actor sees no manifest list", not a failure. Other actors resolve
 * their screens through `fetchConfiguredScreen` and the navigation views. */
export async function fetchPageManifests(): Promise<PageManifestListEntry[]> {
  try {
    return await api.get<PageManifestListEntry[]>('/api/v1/system/page-manifests')
  } catch (error) {
    if (error instanceof UndakitApiError && error.status === 403) return []
    throw error
  }
}

/** Resolves one route through the non-admin by-route endpoint. `null` means the
 * route has no configured screen (404); every other failure is thrown. */
export async function fetchConfiguredScreen(route: string): Promise<PageManifest | null> {
  try {
    return await fetchPageManifestByRoute(route)
  } catch (error) {
    if (error instanceof UndakitApiError && error.status === 404) return null
    throw error
  }
}

export async function fetchPageManifestByName(name: string): Promise<PageManifest> {
  return api.get<PageManifest>(`/api/v1/system/page-manifests/${encodeURIComponent(name)}`)
}

export async function fetchPageManifestByRoute(route: string, version?: string): Promise<PageManifest> {
  const params = new URLSearchParams({ route })
  if (version) params.set('version', version)
  return api.get<PageManifest>(`/api/v1/page-manifests?${params.toString()}`)
}

export async function createPageManifest(data: PageManifest): Promise<unknown> {
  return api.post('/api/v1/system/page-manifests', data)
}

export async function updatePageManifest(name: string, data: PageManifest): Promise<unknown> {
  return api.put(`/api/v1/system/page-manifests/${encodeURIComponent(name)}`, data)
}

export async function deletePageManifest(name: string): Promise<unknown> {
  return api.delete(`/api/v1/system/page-manifests/${encodeURIComponent(name)}`)
}

export async function executeViewAction(
  actionId: string,
  payload: { view: string; component: string; context: Record<string, unknown> },
): Promise<unknown> {
  const { _idempotency_key: idempotencyKey, ...context } = payload.context
  const headers = typeof idempotencyKey === 'string' && idempotencyKey
    ? { 'Idempotency-Key': idempotencyKey }
    : undefined
  // A register sale, for example, creates records and changes stock levels.
  const result = await api.post(`/api/v1/view/action/${encodeURIComponent(actionId)}`, { ...payload, context }, undefined, headers)
  recordsWritten()
  return result
}
